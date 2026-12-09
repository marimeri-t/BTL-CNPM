import { ReservationStatus } from '../../shared_core/enums';
import { StoredParkingTicketRecord, StoredReservationRecord } from '../../infrastructure/persistence/DataStore';
import { RETURN_SLOT_HOLD_MS } from './reservationRules';

export function hasTimeOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

export function hasSlotSchedule(
  slotId: string,
  reservations: StoredReservationRecord[],
  tickets: StoredParkingTicketRecord[],
): boolean {
  return (
    reservations.some(
      ({ reservation }) =>
        (reservation.status === ReservationStatus.CONFIRMED ||
          reservation.status === ReservationStatus.ACTIVE) &&
        reservation.returnSlotId === slotId,
    ) || tickets.some((record) => record.status === 'CONFIRMED' && record.ticket.slotId === slotId)
  );
}

export function hasSlotTimeConflict(
  slotId: string,
  startTime: Date,
  endTime: Date,
  reservations: StoredReservationRecord[],
  tickets: StoredParkingTicketRecord[],
  ignoreTicketId?: string,
): boolean {
  const reservationConflict = reservations.some(({ reservation }) => {
    if (
      reservation.returnSlotId !== slotId ||
      (reservation.status !== ReservationStatus.CONFIRMED &&
        reservation.status !== ReservationStatus.ACTIVE)
    ) {
      return false;
    }

    if (reservation.status === ReservationStatus.ACTIVE) return true;
    if (!(reservation.returnTime instanceof Date) || Number.isNaN(reservation.returnTime.getTime())) {
      return true;
    }

    const holdEnd = new Date(reservation.returnTime.getTime() + RETURN_SLOT_HOLD_MS);
    return hasTimeOverlap(startTime, endTime, reservation.returnTime, holdEnd);
  });
  if (reservationConflict) return true;

  return tickets.some(
    (record) =>
      record.status === 'CONFIRMED' &&
      record.ticket.ticketId !== ignoreTicketId &&
      record.ticket.slotId === slotId &&
      hasTimeOverlap(startTime, endTime, record.ticket.startTime, record.ticket.endTime),
  );
}
