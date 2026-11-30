import { v4 as uuidv4 } from 'uuid';
import { DataStore, StoredReservationRecord } from '../../infrastructure/persistence/DataStore';
import { Reservation, SharedVehicle } from '../../shared_core/entities';
import { ReservationStatus, VehicleStatus } from '../../shared_core/enums';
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
  ) {}

  validateReservationConditions(studentId: string, vehicleId: string): boolean {
    if (this.userService.hasActiveReservation(studentId)) {
      return false;
    }
    const vehicle = this.store.findById<SharedVehicle>('vehicles', vehicleId);
    if (!vehicle) return false;
    return vehicle.isRentable(20);
  }

  createReservation(
    studentId: string,
    vehicleId: string,
    returnHubId: string,
    returnTime: Date,
  ): Reservation {
    return this.store.withTransaction(() => {
      if (!this.validateReservationConditions(studentId, vehicleId)) {
        throw new Error('Reservation conditions not met or vehicle unavailable');
      }

      const vehicle = this.store.findById<SharedVehicle>('vehicles', vehicleId)!;
      const reservationId = uuidv4();
      const startTime = new Date();
      const expiryTime = new Date(startTime.getTime() + 15 * 60 * 1000);
      const otpCode = Math.floor(100000 + Math.random() * 900000).toString();

      vehicle.updateStatus(VehicleStatus.RESERVED);
      this.store.save('vehicles', vehicleId, vehicle);

      const reservation = new Reservation(
        reservationId,
        studentId,
        vehicleId,
        returnHubId,
        ReservationStatus.CONFIRMED,
        startTime,
        expiryTime,
      );
      this.store.save<StoredReservationRecord>('reservations', reservationId, {
        reservation,
        pickupCode: otpCode,
      });

      void returnTime;
      return reservation;
    }, `vehicle:${vehicleId}`);
  }

  generatePickupCode(reservationId: string): PickupCodeDTO {
    const rec = this.store.findById<StoredReservationRecord>('reservations', reservationId);
    if (!rec) {
      throw new Error('Reservation not found');
    }
    return {
      reservationId: rec.reservation.reservationId,
      otpCode: rec.pickupCode,
      qrCode: `QR:${rec.reservation.reservationId}:${rec.pickupCode}`,
      expiresAt: rec.reservation.expiryTime.toISOString(),
    };
  }

  cancelReservation(reservationId: string, reason = 'USER_CANCELLED'): boolean {
    void reason;
    return this.store.withTransaction(() => {
      const rec = this.store.findById<StoredReservationRecord>('reservations', reservationId);
      if (
        !rec ||
        rec.reservation.status === ReservationStatus.CANCELLED ||
        rec.reservation.status === ReservationStatus.COMPLETED
      ) {
        return false;
      }

      rec.reservation.status = ReservationStatus.CANCELLED;
      this.store.save('reservations', reservationId, rec);

      const vehicle = this.store.findById<SharedVehicle>('vehicles', rec.reservation.vehicleId);
      if (vehicle) {
        vehicle.updateStatus(VehicleStatus.AVAILABLE);
        this.store.save('vehicles', vehicle.vehicleId, vehicle);
      }
      return true;
    });
  }

  expireTimedOutReservations(): number {
    return this.store.withTransaction(() => {
      const now = new Date();
      let count = 0;

      for (const rec of this.store.findAll<StoredReservationRecord>('reservations')) {
        if (
          (rec.reservation.status === ReservationStatus.PENDING ||
            rec.reservation.status === ReservationStatus.CONFIRMED) &&
          rec.reservation.expiryTime < now
        ) {
          rec.reservation.status = ReservationStatus.EXPIRED;
          this.store.save('reservations', rec.reservation.reservationId, rec);

          const vehicle = this.store.findById<SharedVehicle>('vehicles', rec.reservation.vehicleId);
          if (vehicle) {
            vehicle.updateStatus(VehicleStatus.AVAILABLE);
            this.store.save('vehicles', vehicle.vehicleId, vehicle);
          }
          count++;
        }
      }
      return count;
    });
  }
}
