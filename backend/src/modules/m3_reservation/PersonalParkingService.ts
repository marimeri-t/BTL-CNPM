import { randomInt } from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import {
  DataStore,
  NotificationLog,
  StoredParkingTicketRecord,
  StoredReservationRecord,
  StoredUserRecord,
} from '../../infrastructure/persistence/DataStore';
import { NotificationService } from '../../infrastructure/integration/NotificationService';
import { WebSocketBroadcaster } from '../../infrastructure/integration/WebSocketBroadcaster';
import { ParkingSlot, ParkingTicket } from '../../shared_core/entities';
import { SlotStatus } from '../../shared_core/enums';
import { hasSlotSchedule, hasSlotTimeConflict } from './parkingSlotAvailability';
import {
  MAX_PERSONAL_PARKING_EXTENSION_MINUTES,
  PERSONAL_PARKING_CHECKIN_HOLD_MS,
} from './reservationRules';

export class PersonalParkingService {
  constructor(
    private readonly store: DataStore = DataStore.getInstance(),
    private readonly notificationService: NotificationService = new NotificationService(),
  ) {}

  private hasSlotConflict(
    slot: ParkingSlot,
    startTime: Date,
    endTime: Date,
    ignoreTicketId?: string,
  ): boolean {
    if (slot.status === SlotStatus.OCCUPIED || slot.status === SlotStatus.MAINTENANCE) {
      return true;
    }

    const reservations = this.store.findAll<StoredReservationRecord>('reservations');
    const tickets = this.store.findAll<StoredParkingTicketRecord>('parkingTickets');
    if (hasSlotTimeConflict(slot.slotId, startTime, endTime, reservations, tickets, ignoreTicketId)) {
      return true;
    }

    return slot.status === SlotStatus.RESERVED && !hasSlotSchedule(slot.slotId, reservations, tickets);
  }

  getAvailableSlots(hubId: string, startTime?: Date, endTime?: Date): ParkingSlot[] {
    return this.store.findAll<ParkingSlot>('parkingSlots').filter((s) => {
      if (s.hubId !== hubId) return false;
      if (startTime && endTime) {
        return !this.hasSlotConflict(s, startTime, endTime);
      }
      return s.status === SlotStatus.AVAILABLE;
    });
  }

  reserveSlotForPersonalVehicle(
    studentId: string,
    slotId: string,
    startTime: Date,
    endTime: Date,
    licensePlate: string,
  ): ParkingTicket {
    const now = Date.now();
    if (
      Number.isNaN(startTime.getTime()) ||
      Number.isNaN(endTime.getTime()) ||
      endTime.getTime() <= startTime.getTime()
    ) {
      throw new Error('Giờ rời đi dự kiến phải sau giờ đến dự kiến.');
    }
    if (startTime.getTime() < now - 60_000) {
      throw new Error('Giờ đến dự kiến không được ở quá khứ.');
    }
    const normalizedPlate = licensePlate.trim();
    if (!normalizedPlate || normalizedPlate.length > 20) {
      throw new Error('Vui lòng nhập biển số xe hợp lệ (tối đa 20 ký tự).');
    }

    return this.store.withTransaction(() => {
      const slot = this.store.findById<ParkingSlot>('parkingSlots', slotId);
      if (!slot || this.hasSlotConflict(slot, startTime, endTime)) {
        throw new Error('Khung giờ này tại Hub đã kín chỗ đỗ cá nhân.');
      }

      const ticketId = uuidv4();
      const qrCode = `PARK_QR:${ticketId}:${slotId}`;
      const pinCode = randomInt(100000, 1000000).toString();

      slot.updateState(SlotStatus.RESERVED, new Date());
      this.store.save('parkingSlots', slotId, slot);

      const ticket = new ParkingTicket(
        ticketId,
        studentId,
        slotId,
        startTime,
        endTime,
        qrCode,
        normalizedPlate,
      );
      this.store.save<StoredParkingTicketRecord>('parkingTickets', ticketId, {
        ticket,
        status: 'CONFIRMED',
        pinCode,
        checkedInAt: null,
      });
      return ticket;
    }, `slot:${slotId}`);
  }

  checkInParking(ticketId: string, studentId: string): ParkingTicket {
    const currentRecord = this.store.findById<StoredParkingTicketRecord>('parkingTickets', ticketId);
    if (!currentRecord || currentRecord.ticket.studentId !== studentId || currentRecord.status !== 'CONFIRMED') {
      throw new Error('Vé đỗ xe không hợp lệ hoặc không thuộc tài khoản của bạn.');
    }
    if (!currentRecord.checkedInAt) {
      const now = Date.now();
      const startTime = currentRecord.ticket.startTime.getTime();
      const holdDeadline = startTime + PERSONAL_PARKING_CHECKIN_HOLD_MS;
      if (now < startTime) {
        throw new Error('Chưa đến giờ check-in của vé đỗ xe.');
      }
      if (now > holdDeadline) {
        this.store.withTransaction(() => this.releaseParkingTicket(currentRecord, 'EXPIRED'));
        throw new Error('Vé đỗ xe đã hết thời hạn check-in.');
      }
    }

    return this.store.withTransaction(() => {
      const rec = this.store.findById<StoredParkingTicketRecord>('parkingTickets', ticketId);
      if (!rec || rec.ticket.studentId !== studentId || rec.status !== 'CONFIRMED') {
        throw new Error('Vé đỗ xe không hợp lệ hoặc không thuộc tài khoản của bạn.');
      }
      if (rec.checkedInAt) return rec.ticket;
      rec.checkedInAt = new Date().toISOString();
      this.store.save('parkingTickets', ticketId, rec);

      const slot = this.store.findById<ParkingSlot>('parkingSlots', rec.ticket.slotId);
      if (slot) {
        slot.updateState(SlotStatus.OCCUPIED, new Date());
        this.store.save('parkingSlots', slot.slotId, slot);
      }
      return rec.ticket;
    });
  }

  extendParkingTime(ticketId: string, studentId: string, extraMinutes: number): ParkingTicket {
    if (
      !Number.isInteger(extraMinutes) ||
      extraMinutes <= 0 ||
      extraMinutes > MAX_PERSONAL_PARKING_EXTENSION_MINUTES
    ) {
      throw new Error('Thời gian gia hạn phải từ 1 đến 1440 phút.');
    }

    return this.store.withTransaction(() => {
      const rec = this.store.findById<StoredParkingTicketRecord>('parkingTickets', ticketId);
      if (!rec || rec.ticket.studentId !== studentId || rec.status !== 'CONFIRMED') {
        throw new Error('Vé đỗ xe không hợp lệ hoặc không thuộc tài khoản của bạn.');
      }
      if (!rec.checkedInAt) {
        throw new Error('Cần check-in trước khi gia hạn thời gian đỗ xe.');
      }

      const currentEnd = rec.ticket.endTime;
      const newEnd = new Date(currentEnd.getTime() + extraMinutes * 60 * 1000);

      const nextSlotConflict = hasSlotTimeConflict(
        rec.ticket.slotId,
        currentEnd,
        newEnd,
        this.store.findAll<StoredReservationRecord>('reservations'),
        this.store.findAll<StoredParkingTicketRecord>('parkingTickets'),
        ticketId,
      );

      if (nextSlotConflict) {
        throw new Error(
          'Không thể gia hạn do vị trí đỗ đã được đặt ở khung giờ tiếp theo. Vui lòng di chuyển xe trước khi hết giờ.',
        );
      }

      rec.ticket.endTime = newEnd;
      this.store.save('parkingTickets', ticketId, rec);
      return rec.ticket;
    });
  }

  private releaseParkingTicket(
    rec: StoredParkingTicketRecord,
    nextStatus: 'CANCELLED' | 'EXPIRED' | 'COMPLETED',
  ): void {
    rec.status = nextStatus;
    this.store.save('parkingTickets', rec.ticket.ticketId, rec);

    const slot = this.store.findById<ParkingSlot>('parkingSlots', rec.ticket.slotId);
    if (slot) {
      const hasOtherSchedule = hasSlotSchedule(
        slot.slotId,
        this.store.findAll<StoredReservationRecord>('reservations'),
        this.store.findAll<StoredParkingTicketRecord>('parkingTickets'),
      );
      slot.updateState(hasOtherSchedule ? SlotStatus.RESERVED : SlotStatus.AVAILABLE, new Date());
      this.store.save('parkingSlots', slot.slotId, slot);
    }
  }

  cancelPersonalParking(ticketId: string, studentId: string): boolean {
    return this.store.withTransaction(() => {
      const rec = this.store.findById<StoredParkingTicketRecord>('parkingTickets', ticketId);
      if (!rec || rec.ticket.studentId !== studentId || rec.status !== 'CONFIRMED') return false;
      if (rec.checkedInAt) {
        throw new Error('Không thể hủy vé sau khi đã check-in.');
      }
      this.releaseParkingTicket(rec, 'CANCELLED');
      return true;
    });
  }

  expireTimedOutParkingTickets(): number {
    const expiredRecords: StoredParkingTicketRecord[] = [];
    let completed = 0;

    const count = this.store.withTransaction(() => {
      const nowMs = Date.now();
      let expired = 0;

      for (const rec of this.store.findAll<StoredParkingTicketRecord>('parkingTickets')) {
        if (rec.status !== 'CONFIRMED') continue;
        if (rec.checkedInAt && nowMs >= rec.ticket.endTime.getTime()) {
          this.releaseParkingTicket(rec, 'COMPLETED');
          completed++;
          continue;
        }
        if (rec.checkedInAt) continue;
        const holdDeadlineMs = rec.ticket.startTime.getTime() + PERSONAL_PARKING_CHECKIN_HOLD_MS;
        if (nowMs > holdDeadlineMs) {
          this.releaseParkingTicket(rec, 'EXPIRED');
          expiredRecords.push(rec);
          expired++;
        }
      }
      return expired;
    });

    for (const rec of expiredRecords) {
      const message = `Vé đặt chỗ đỗ đã bị hủy do quá thời hạn ${PERSONAL_PARKING_CHECKIN_HOLD_MS / 60000} phút không check-in.`;
      const userRec = this.store.findById<StoredUserRecord>('users', rec.ticket.studentId);
      const log: NotificationLog = {
        logId: uuidv4(),
        sessionId: rec.ticket.ticketId,
        recipientId: rec.ticket.studentId,
        channel: 'PUSH',
        message,
        status: 'SENT',
        retryCount: 0,
        createdAt: new Date().toISOString(),
      };
      this.store.save('notificationLogs', log.logId, log);
      WebSocketBroadcaster.broadcast('NOTIFICATION', {
        userId: rec.ticket.studentId,
        title: 'Vé đỗ xe hết hạn',
        message,
      });
      if (userRec) {
        void this.notificationService.notifyUser(
          rec.ticket.studentId,
          userRec.user.getPhoneNumber(),
          'Vé đỗ xe hết hạn',
          message,
        );
      }
    }

    if (count > 0) {
      WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'PARKING_EXPIRED', count });
    }
    if (completed > 0) {
      WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'PARKING_COMPLETED', count: completed });
    }

    return count;
  }
}
