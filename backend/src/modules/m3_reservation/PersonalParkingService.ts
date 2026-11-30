import { v4 as uuidv4 } from 'uuid';
import { DataStore, StoredParkingTicketRecord } from '../../infrastructure/persistence/DataStore';
import { ParkingSlot, ParkingTicket } from '../../shared_core/entities';
import { SlotStatus } from '../../shared_core/enums';

export class PersonalParkingService {
  constructor(private readonly store: DataStore = DataStore.getInstance()) {}

  getAvailableSlots(hubId: string): ParkingSlot[] {
    return this.store
      .findAll<ParkingSlot>('parkingSlots')
      .filter((s) => s.hubId === hubId && s.status === SlotStatus.AVAILABLE);
  }

  reserveSlotForPersonalVehicle(
    studentId: string,
    slotId: string,
    startTime: Date,
    endTime: Date,
  ): ParkingTicket {
    return this.store.withTransaction(() => {
      const slot = this.store.findById<ParkingSlot>('parkingSlots', slotId);
      if (!slot || slot.status !== SlotStatus.AVAILABLE) {
        throw new Error('Parking slot is not available');
      }

      const ticketId = uuidv4();
      const qrCode = `PARK_QR:${ticketId}:${slotId}`;

      slot.updateState(SlotStatus.RESERVED, new Date());
      this.store.save('parkingSlots', slotId, slot);

      const ticket = new ParkingTicket(ticketId, studentId, slotId, startTime, endTime, qrCode);
      this.store.save<StoredParkingTicketRecord>('parkingTickets', ticketId, {
        ticket,
        status: 'CONFIRMED',
      });
      return ticket;
    }, `slot:${slotId}`);
  }

  extendParkingTime(ticketId: string, extraMinutes: number): ParkingTicket {
    return this.store.withTransaction(() => {
      const rec = this.store.findById<StoredParkingTicketRecord>('parkingTickets', ticketId);
      if (!rec) throw new Error('Parking ticket not found');

      rec.ticket.endTime = new Date(rec.ticket.endTime.getTime() + extraMinutes * 60 * 1000);
      this.store.save('parkingTickets', ticketId, rec);
      return rec.ticket;
    });
  }

  cancelPersonalParking(ticketId: string): boolean {
    return this.store.withTransaction(() => {
      const rec = this.store.findById<StoredParkingTicketRecord>('parkingTickets', ticketId);
      if (!rec || rec.status === 'CANCELLED') return false;

      rec.status = 'CANCELLED';
      this.store.save('parkingTickets', ticketId, rec);

      const slot = this.store.findById<ParkingSlot>('parkingSlots', rec.ticket.slotId);
      if (slot) {
        slot.updateState(SlotStatus.AVAILABLE, new Date());
        this.store.save('parkingSlots', slot.slotId, slot);
      }
      return true;
    });
  }
}
