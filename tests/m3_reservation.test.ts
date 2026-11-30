import { describe, it, expect, beforeEach } from 'vitest';
import { DataStore } from '../backend/src/infrastructure/persistence/DataStore';
import { SeedData } from '../backend/src/infrastructure/persistence/SeedData';
import { PersonalParkingService } from '../backend/src/modules/m3_reservation/PersonalParkingService';
import { VehicleReservationService } from '../backend/src/modules/m3_reservation/VehicleReservationService';
import { SharedVehicle } from '../backend/src/shared_core/entities';
import { VehicleStatus } from '../backend/src/shared_core/enums';

describe('Module 3: Reservation, Usage & Personal Parking (TC-M3-01 .. TC-M3-21)', () => {
  let store: DataStore;

  beforeEach(() => {
    store = new DataStore();
    SeedData.seed(store);
  });

  it('TC-M3-04: Reserves personal parking slot with concurrency guard', () => {
    const parking = new PersonalParkingService(store);
    const ticket = parking.reserveSlotForPersonalVehicle(
      'usr-stu-1',
      'HUB_KTX_A_SLOT_3',
      new Date(),
      new Date(Date.now() + 3600_000),
    );
    expect(ticket.qrCode).toContain('PARK_QR:');

    expect(() =>
      parking.reserveSlotForPersonalVehicle('usr-stu-2', 'HUB_KTX_A_SLOT_3', new Date(), new Date(Date.now() + 3600_000)),
    ).toThrow();
  });

  it('TC-M3-06: Rejects reservation for vehicle with battery < 20% (VEH_006 = 18%)', () => {
    const resService = new VehicleReservationService(store);
    expect(() =>
      resService.createReservation('usr-stu-1', 'VEH_006', 'HUB_METRO', new Date(Date.now() + 3600_000)),
    ).toThrow();
  });

  it('TC-M3-07: Rolls back cleanly on simulated DataStore connection error', () => {
    const resService = new VehicleReservationService(store);
    store.setSimulateConnectionError(true);

    expect(() =>
      resService.createReservation('usr-stu-1', 'VEH_001', 'HUB_METRO', new Date(Date.now() + 3600_000)),
    ).toThrow(/Simulated DataStore connection error/);

    store.setSimulateConnectionError(false);
    expect(store.reservations.size).toBe(0);
    expect(store.findById<SharedVehicle>('vehicles', 'VEH_001')?.status).toBe(VehicleStatus.AVAILABLE);
  });
});
