import { describe, it, expect, beforeEach } from 'vitest';
import { DataStore } from '../backend/src/infrastructure/persistence/DataStore';
import { SeedData } from '../backend/src/infrastructure/persistence/SeedData';
import { AuthService } from '../backend/src/modules/m1_account/AuthService';
import { VehicleReservationService } from '../backend/src/modules/m3_reservation/VehicleReservationService';
import { IncidentService } from '../backend/src/modules/m6_dispatch_incident/IncidentService';
import { DeviceType, ReservationStatus, VehicleStatus } from '../backend/src/shared_core/enums';
import { SharedVehicle } from '../backend/src/shared_core/entities';

describe('Overall E2E Flows (TC-OV-01 .. TC-OV-10)', () => {
  let store: DataStore;

  beforeEach(() => {
    store = new DataStore();
    SeedData.seed(store);
  });

  it('TC-OV-01 & TC-OV-08: Student reserves vehicle with concurrency lock and prevents double-booking', () => {
    const resService = new VehicleReservationService(store);
    const r1 = resService.createReservation('usr-stu-1', 'VEH_001', 'HUB_METRO', new Date(Date.now() + 3600_000));
    expect(r1.status).toBe(ReservationStatus.CONFIRMED);

    // Second student attempting to book the same vehicle must fail
    expect(() =>
      resService.createReservation('usr-stu-2', 'VEH_001', 'HUB_METRO', new Date(Date.now() + 3600_000)),
    ).toThrow();
  });

  it('TC-OV-04: Cross-module incident sets vehicle to MAINTENANCE and cancels active reservation', () => {
    const resService = new VehicleReservationService(store);
    const incidentService = new IncidentService(store);

    const r1 = resService.createReservation('usr-stu-1', 'VEH_001', 'HUB_METRO', new Date(Date.now() + 3600_000));
    incidentService.createIncident('VEH_001', DeviceType.VEHICLE, 'Flat tire');

    const vehicle = store.findById<SharedVehicle>('vehicles', 'VEH_001')!;
    const resRecord = store.reservations.get(r1.reservationId)!;
    expect(vehicle.status).toBe(VehicleStatus.MAINTENANCE);
    expect(resRecord.reservation.status).toBe(ReservationStatus.CANCELLED);
  });

  it('TC-OV-07: Expired reservation (>15 min) automatically releases vehicle back to AVAILABLE', () => {
    const resService = new VehicleReservationService(store);
    const r1 = resService.createReservation('usr-stu-1', 'VEH_002', 'HUB_METRO', new Date(Date.now() + 3600_000));

    const rec = store.reservations.get(r1.reservationId)!;
    rec.reservation.expiryTime = new Date(Date.now() - 60_000);

    const expiredCount = resService.expireTimedOutReservations();
    expect(expiredCount).toBe(1);

    const vehicle = store.findById<SharedVehicle>('vehicles', 'VEH_002')!;
    expect(vehicle.status).toBe(VehicleStatus.AVAILABLE);
  });

  it('TC-OV-05: AuthService authenticates seeded Student and Operator accounts', () => {
    const auth = new AuthService(store);
    const stuToken = auth.authenticate('student@hcmut.edu.vn', '123456');
    const opToken = auth.authenticate('operator@vnu.edu.vn', '123456');
    expect(stuToken.role).toBe('STUDENT');
    expect(opToken.role).toBe('OPERATOR');
  });
});
