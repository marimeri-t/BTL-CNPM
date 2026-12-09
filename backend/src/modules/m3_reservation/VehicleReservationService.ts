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
import { ParkingSlot, Reservation, SharedVehicle } from '../../shared_core/entities';
import { ReservationStatus, SlotStatus, VehicleStatus } from '../../shared_core/enums';
import { hasSlotSchedule, hasSlotTimeConflict } from './parkingSlotAvailability';
import {
  MIN_RENTAL_BATTERY_LEVEL,
  RETURN_SLOT_HOLD_MS,
  VEHICLE_PICKUP_HOLD_MS,
} from './reservationRules';
import { UserService } from './UserService';

export interface PickupCodeDTO {
  reservationId: string;
  otpCode: string;
  qrCode: string;
  expiresAt: string;
}

export class VehicleReservationService {
  constructor(
    private readonly store: DataStore = DataStore.getInstance(),
    private readonly userService: UserService = new UserService(store),
    private readonly notificationService: NotificationService = new NotificationService(),
  ) {}

  private checkReservationPreconditions(
    studentId: string,
    vehicleId: string,
    mutateOnLowBattery: boolean,
  ): { ok: boolean; errorMessage?: string } {
    if (this.userService.hasActiveReservation(studentId)) {
      return {
        ok: false,
        errorMessage: 'Bạn đang có đơn đặt xe hoặc chuyến đi chưa hoàn tất.',
      };
    }
    const vehicle = this.store.findById<SharedVehicle>('vehicles', vehicleId);
    if (!vehicle) {
      return {
        ok: false,
        errorMessage: 'Không tìm thấy phương tiện.',
      };
    }
    if (vehicle.status === VehicleStatus.RESERVED || vehicle.status === VehicleStatus.IN_USE) {
      return {
        ok: false,
        errorMessage: 'Phương tiện này vừa được đặt bởi người dùng khác. Vui lòng chọn xe khác.',
      };
    }
    if (vehicle.batteryLevel <= MIN_RENTAL_BATTERY_LEVEL) {
      if (mutateOnLowBattery) {
        vehicle.updateStatus(VehicleStatus.NEEDS_CHARGING);
        this.store.save('vehicles', vehicleId, vehicle);
      }
      return {
        ok: false,
        errorMessage: `Phương tiện hiện không đủ dung lượng pin để cho thuê (cần trên ${MIN_RENTAL_BATTERY_LEVEL}%). Vui lòng chọn xe khác.`,
      };
    }
    if (!vehicle.isRentable(MIN_RENTAL_BATTERY_LEVEL)) {
      return {
        ok: false,
        errorMessage: 'Phương tiện hiện không khả dụng.',
      };
    }
    return { ok: true };
  }

  validateReservationConditions(studentId: string, vehicleId: string): boolean {
    return this.checkReservationPreconditions(studentId, vehicleId, false).ok;
  }

  createReservation(
    studentId: string,
    vehicleId: string,
    returnHubId: string,
    returnTime: Date,
  ): Reservation {
    if (!(returnTime instanceof Date) || Number.isNaN(returnTime.getTime()) || returnTime.getTime() <= Date.now()) {
      throw new Error('Thời gian trả xe dự kiến phải là thời điểm hợp lệ trong tương lai.');
    }

    const preconditions = this.checkReservationPreconditions(studentId, vehicleId, true);
    if (!preconditions.ok) {
      throw new Error(preconditions.errorMessage || 'Reservation conditions not met or vehicle unavailable');
    }

    return this.store.withTransaction(() => {
      const check = this.checkReservationPreconditions(studentId, vehicleId, false);
      if (!check.ok) {
        throw new Error(check.errorMessage || 'Reservation conditions not met or vehicle unavailable');
      }

      const reservations = this.store.findAll<StoredReservationRecord>('reservations');
      const tickets = this.store.findAll<StoredParkingTicketRecord>('parkingTickets');
      const returnWindowEnd = new Date(returnTime.getTime() + RETURN_SLOT_HOLD_MS);
      const returnSlot = this.store.findAll<ParkingSlot>('parkingSlots').find((slot) => {
        if (
          slot.hubId !== returnHubId ||
          slot.status === SlotStatus.OCCUPIED ||
          slot.status === SlotStatus.MAINTENANCE
        ) {
          return false;
        }
        if (slot.status === SlotStatus.RESERVED && !hasSlotSchedule(slot.slotId, reservations, tickets)) {
          return false;
        }
        return !hasSlotTimeConflict(
          slot.slotId,
          returnTime,
          returnWindowEnd,
          reservations,
          tickets,
        );
      });

      if (!returnSlot) {
        throw new Error(
          'Hub trả xe đã chọn không còn chỗ đỗ trống trong khoảng thời gian này. Vui lòng chọn Hub trả xe khác hoặc điều chỉnh thời gian trả.',
        );
      }

      const vehicle = this.store.findById<SharedVehicle>('vehicles', vehicleId)!;
      const reservationId = uuidv4();
      const startTime = new Date();
      const expiryTime = new Date(startTime.getTime() + VEHICLE_PICKUP_HOLD_MS);
      const otpCode = randomInt(100000, 1000000).toString();

      vehicle.updateStatus(VehicleStatus.RESERVED);
      this.store.save('vehicles', vehicleId, vehicle);

      returnSlot.updateState(SlotStatus.RESERVED, new Date());
      this.store.save('parkingSlots', returnSlot.slotId, returnSlot);

      const reservation = new Reservation(
        reservationId,
        studentId,
        vehicleId,
        returnHubId,
        ReservationStatus.CONFIRMED,
        startTime,
        expiryTime,
        returnTime,
        returnSlot.slotId,
      );
      this.store.save<StoredReservationRecord>('reservations', reservationId, {
        reservation,
        pickupCode: otpCode,
      });

      return reservation;
    }, `vehicle:${vehicleId}`);
  }

  generatePickupCode(reservationId: string, studentId: string): PickupCodeDTO {
    const rec = this.store.findById<StoredReservationRecord>('reservations', reservationId);
    if (
      !rec ||
      rec.reservation.studentId !== studentId ||
      rec.reservation.status !== ReservationStatus.CONFIRMED ||
      Date.now() > rec.reservation.expiryTime.getTime()
    ) {
      throw new Error('Không tìm thấy đơn đặt xe thuộc tài khoản của bạn.');
    }
    return {
      reservationId: rec.reservation.reservationId,
      otpCode: rec.pickupCode,
      qrCode: `QR:${rec.reservation.reservationId}:${rec.pickupCode}`,
      expiresAt: rec.reservation.expiryTime.toISOString(),
    };
  }

  private releaseReservationResources(
    rec: StoredReservationRecord,
    nextStatus: ReservationStatus.CANCELLED | ReservationStatus.EXPIRED,
  ): void {
    rec.reservation.status = nextStatus;
    this.store.save('reservations', rec.reservation.reservationId, rec);

    const vehicle = this.store.findById<SharedVehicle>('vehicles', rec.reservation.vehicleId);
    if (vehicle && vehicle.status === VehicleStatus.RESERVED) {
      vehicle.updateStatus(VehicleStatus.AVAILABLE);
      this.store.save('vehicles', vehicle.vehicleId, vehicle);
    }

    if (rec.reservation.returnSlotId) {
      const returnSlot = this.store.findById<ParkingSlot>('parkingSlots', rec.reservation.returnSlotId);
      if (returnSlot && returnSlot.status === SlotStatus.RESERVED) {
        const keepReserved = hasSlotSchedule(
          returnSlot.slotId,
          this.store.findAll<StoredReservationRecord>('reservations'),
          this.store.findAll<StoredParkingTicketRecord>('parkingTickets'),
        );
        returnSlot.updateState(keepReserved ? SlotStatus.RESERVED : SlotStatus.AVAILABLE, new Date());
        this.store.save('parkingSlots', returnSlot.slotId, returnSlot);
      }
    }
  }

  cancelReservation(reservationId: string, studentId: string, reason = 'USER_CANCELLED'): boolean {
    const nextStatus =
      reason === 'EXPIRED' ? ReservationStatus.EXPIRED : ReservationStatus.CANCELLED;

    return this.store.withTransaction(() => {
      const rec = this.store.findById<StoredReservationRecord>('reservations', reservationId);
      if (
        !rec ||
        rec.reservation.studentId !== studentId ||
        (rec.reservation.status !== ReservationStatus.PENDING &&
          rec.reservation.status !== ReservationStatus.CONFIRMED)
      ) {
        return false;
      }

      this.releaseReservationResources(rec, nextStatus);
      return true;
    });
  }

  expireTimedOutReservations(): number {
    const expiredRecords: StoredReservationRecord[] = [];

    const count = this.store.withTransaction(() => {
      const now = new Date();
      let expired = 0;

      for (const rec of this.store.findAll<StoredReservationRecord>('reservations')) {
        if (
          (rec.reservation.status === ReservationStatus.PENDING ||
            rec.reservation.status === ReservationStatus.CONFIRMED) &&
          rec.reservation.expiryTime < now
        ) {
          this.releaseReservationResources(rec, ReservationStatus.EXPIRED);
          expiredRecords.push(rec);
          expired++;
        }
      }
      return expired;
    });

    for (const rec of expiredRecords) {
      const message = `Đơn đặt xe đã bị hủy do quá thời hạn ${VEHICLE_PICKUP_HOLD_MS / 60000} phút.`;
      const userRec = this.store.findById<StoredUserRecord>('users', rec.reservation.studentId);
      const log: NotificationLog = {
        logId: uuidv4(),
        sessionId: rec.reservation.reservationId,
        recipientId: rec.reservation.studentId,
        channel: 'PUSH',
        message,
        status: 'SENT',
        retryCount: 0,
        createdAt: new Date().toISOString(),
      };
      this.store.save('notificationLogs', log.logId, log);
      WebSocketBroadcaster.broadcast('NOTIFICATION', {
        userId: rec.reservation.studentId,
        title: 'Đơn đặt xe hết hạn',
        message,
      });
      if (userRec) {
        void this.notificationService.notifyUser(
          rec.reservation.studentId,
          userRec.user.getPhoneNumber(),
          'Đơn đặt xe hết hạn',
          message,
        );
      }
    }

    if (count > 0) {
      WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'RESERVATIONS_EXPIRED', count });
    }

    return count;
  }
}
