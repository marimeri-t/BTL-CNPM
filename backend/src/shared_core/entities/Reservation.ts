import { ReservationStatus } from '../enums';
import { Vehicle } from './Vehicle';

export class Reservation {
  constructor(
    public readonly reservationId: string,
    public readonly studentId: string,
    public vehicleId: string,
    public returnHubId: string,
    public status: ReservationStatus = ReservationStatus.PENDING,
    public startTime: Date = new Date(),
    public expiryTime: Date = new Date(Date.now() + 15 * 60 * 1000),
    public returnTime: Date = new Date(Date.now() + 60 * 60 * 1000),
    public returnSlotId: string | null = null,
  ) {}

  cancelAndReassign(): Vehicle | null {
    // TODO: Cancel active reservation and attempt to reassign an available SharedVehicle at the same Hub
    this.status = ReservationStatus.CANCELLED;
    return null;
  }
}
