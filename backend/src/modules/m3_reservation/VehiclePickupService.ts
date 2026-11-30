import { v4 as uuidv4 } from 'uuid';
import { DataStore, StoredReservationRecord } from '../../infrastructure/persistence/DataStore';
import { GPSLocationService } from '../../infrastructure/integration/GPSLocationService';
import { IoTLockService } from '../../infrastructure/integration/IoTLockService';
import { Location, ParkingSlot, SharedVehicle, Trip } from '../../shared_core/entities';
import { ReservationStatus, SlotStatus, VehicleStatus } from '../../shared_core/enums';

export class VehiclePickupService {
  constructor(
    private readonly store: DataStore = DataStore.getInstance(),
    private readonly gpsService: GPSLocationService = new GPSLocationService(),
    private readonly iotLockService: IoTLockService = new IoTLockService(),
  ) {}

  verifyPickupCodeAndLocation(
    reservationId: string,
    code: string,
    userLocation: Location,
  ): boolean {
    const rec = this.store.findById<StoredReservationRecord>('reservations', reservationId);
    if (!rec || rec.reservation.status !== ReservationStatus.CONFIRMED) return false;
    if (new Date() > rec.reservation.expiryTime) return false;
    if (rec.pickupCode !== code) return false;

    const vehicle = this.store.findById<SharedVehicle>('vehicles', rec.reservation.vehicleId);
    if (vehicle?.currentHub) {
      if (!this.gpsService.verifyProximity(userLocation, vehicle.currentHub.location, 0.5)) {
        return false;
      }
    }
    return true;
  }

  async unlockVehicleAndStartTrip(reservationId: string): Promise<Trip> {
    const rec = this.store.findById<StoredReservationRecord>('reservations', reservationId);
    if (!rec) {
      throw new Error('Reservation not found');
    }

    const vehicle = this.store.findById<SharedVehicle>('vehicles', rec.reservation.vehicleId);
    if (!vehicle) {
      throw new Error('Vehicle not found');
    }

    const unlocked = await this.iotLockService.unlockVehicle(
      vehicle.vehicleId,
      vehicle.currentSlot?.slotId,
    );
    if (!unlocked) {
      throw new Error('Failed to unlock vehicle via IoT Lock Service');
    }

    const tripId = uuidv4();
    const startTime = new Date();
    const startHubId = vehicle.currentHub?.hubId ?? 'UNKNOWN';

    this.store.withTransaction(() => {
      rec.reservation.status = ReservationStatus.ACTIVE;
      this.store.save('reservations', reservationId, rec);

      if (vehicle.currentSlot) {
        const slot = this.store.findById<ParkingSlot>('parkingSlots', vehicle.currentSlot.slotId);
        if (slot) {
          slot.updateState(SlotStatus.AVAILABLE, new Date());
          this.store.save('parkingSlots', slot.slotId, slot);
        }
      }

      vehicle.status = VehicleStatus.IN_USE;
      vehicle.currentSlot = null;
      vehicle.lastUpdated = new Date();
      this.store.save('vehicles', vehicle.vehicleId, vehicle);

      const trip = new Trip(tripId, rec.reservation.studentId, vehicle.vehicleId, startHubId, null, startTime, null);
      this.store.save('trips', tripId, trip);
    });

    return this.store.findById<Trip>('trips', tripId)!;
  }
}
