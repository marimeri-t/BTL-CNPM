import { DataStore, StoredReservationRecord } from '../../infrastructure/persistence/DataStore';
import { ReservationStatus } from '../../shared_core/enums';

export class UserService {
  constructor(private readonly store: DataStore = DataStore.getInstance()) {}

  hasActiveReservation(studentId: string): boolean {
    const activeStatuses = new Set([
      ReservationStatus.PENDING,
      ReservationStatus.CONFIRMED,
      ReservationStatus.ACTIVE,
    ]);
    for (const rec of this.store.findAll<StoredReservationRecord>('reservations')) {
      if (rec.reservation.studentId === studentId && activeStatuses.has(rec.reservation.status)) {
        return true;
      }
    }
    return false;
  }
}
