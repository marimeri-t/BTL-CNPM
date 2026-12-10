import { randomUUID } from 'node:crypto';
import { existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { DataStore } from '../backend/src/infrastructure/persistence/DataStore';
import { SeedData } from '../backend/src/infrastructure/persistence/SeedData';
import { IoTLockService } from '../backend/src/infrastructure/integration/IoTLockService';
import { PersonalParkingService } from '../backend/src/modules/m3_reservation/PersonalParkingService';
import { VehiclePickupService } from '../backend/src/modules/m3_reservation/VehiclePickupService';
import { VehicleReservationService } from '../backend/src/modules/m3_reservation/VehicleReservationService';
import { Hub, Location, ParkingSlot, Reservation, SharedVehicle } from '../backend/src/shared_core/entities';
import { ReservationStatus, SlotStatus, VehicleStatus } from '../backend/src/shared_core/enums';

describe('Module 3: Reservation, Usage & Personal Parking (TC-M3-01 .. TC-M3-21)', () => {
  let store: DataStore;

  beforeEach(() => {
    store = new DataStore(':memory:');
    SeedData.seed(store);
  });

  afterEach(() => {
    store.close();
  });

  it('TC-M3-01 & UC06: Locks return slot at returnHubId and releases both vehicle and slot on cancel', () => {
    const resService = new VehicleReservationService(store);
    const reservation = resService.createReservation(
      'usr-stu-1',
      'VEH_001',
      'HUB_METRO',
      new Date(Date.now() + 3600_000),
    );

    expect(reservation.returnSlotId).toBeTruthy();
    const lockedReturnSlot = store.findById<ParkingSlot>('parkingSlots', reservation.returnSlotId!)!;
    expect(lockedReturnSlot.status).toBe(SlotStatus.RESERVED);
    expect(store.findById<SharedVehicle>('vehicles', 'VEH_001')?.status).toBe(VehicleStatus.RESERVED);

    const cancelled = resService.cancelReservation(reservation.reservationId, 'usr-stu-1');
    expect(cancelled).toBe(true);
    expect(store.findById<SharedVehicle>('vehicles', 'VEH_001')?.status).toBe(VehicleStatus.AVAILABLE);
    expect(store.findById<ParkingSlot>('parkingSlots', reservation.returnSlotId!)?.status).toBe(
      SlotStatus.AVAILABLE,
    );
  });

  it('UC06-E2: Rejects reservation when return Hub has no available parking slot', () => {
    for (const slot of store.findAll<ParkingSlot>('parkingSlots')) {
      if (slot.hubId === 'HUB_METRO') {
        slot.updateState(SlotStatus.OCCUPIED, new Date());
        store.save('parkingSlots', slot.slotId, slot);
      }
    }

    const resService = new VehicleReservationService(store);
    expect(() =>
      resService.createReservation('usr-stu-1', 'VEH_001', 'HUB_METRO', new Date(Date.now() + 3600_000)),
    ).toThrow(/không còn chỗ đỗ trống/i);
  });

  it('TC-M3-04: Reserves personal parking slot with overlap & concurrency guard', () => {
    const parking = new PersonalParkingService(store);
    const start = new Date(Date.now() + 60_000);
    const end = new Date(Date.now() + 3600_000);

    const ticket = parking.reserveSlotForPersonalVehicle(
      'usr-stu-1',
      'HUB_KTX_A_SLOT_3',
      start,
      end,
      '59-ABC-123.45',
    );
    expect(ticket.qrCode).toContain('PARK_QR:');

    // Overlapping window on same slot must throw E1
    expect(() =>
      parking.reserveSlotForPersonalVehicle(
        'usr-stu-2',
        'HUB_KTX_A_SLOT_3',
        start,
        end,
        '59-XYZ-987.65',
      ),
    ).toThrow(/kín chỗ đỗ cá nhân/i);

    // Non-overlapping future window on same slot succeeds
    const futureTicket = parking.reserveSlotForPersonalVehicle(
      'usr-stu-2',
      'HUB_KTX_A_SLOT_3',
      new Date(end.getTime() + 60_000),
      new Date(end.getTime() + 3600_000),
      '59-XYZ-987.65',
    );
    expect(futureTicket.ticketId).toBeTruthy();

    // Extending usr-stu-1 into usr-stu-2's slot window must throw E2
    const firstRecord = store.parkingTickets.get(ticket.ticketId)!;
    firstRecord.ticket.startTime = new Date(Date.now() - 60_000);
    firstRecord.checkedInAt = new Date().toISOString();
    store.save('parkingTickets', ticket.ticketId, firstRecord);
    expect(() => parking.extendParkingTime(ticket.ticketId, 'usr-stu-1', 30)).toThrow(
      /khung giờ tiếp theo/i,
    );
  });

  it('UC09: Cancelling an unchecked-in parking ticket releases its slot', () => {
    const parking = new PersonalParkingService(store);
    const start = new Date(Date.now() + 60_000);
    const end = new Date(Date.now() + 3600_000);
    const slotId = 'HUB_KTX_A_SLOT_3';
    const ticket = parking.reserveSlotForPersonalVehicle(
      'usr-stu-1',
      slotId,
      start,
      end,
      '59-ABC-123.45',
    );

    expect(store.findById<ParkingSlot>('parkingSlots', slotId)?.status).toBe(SlotStatus.RESERVED);
    expect(parking.cancelPersonalParking(ticket.ticketId, 'usr-stu-1')).toBe(true);
    expect(store.parkingTickets.get(ticket.ticketId)?.status).toBe('CANCELLED');
    expect(store.findById<ParkingSlot>('parkingSlots', slotId)?.status).toBe(SlotStatus.AVAILABLE);
    expect(parking.getAvailableSlots('HUB_KTX_A', start, end).some((slot) => slot.slotId === slotId)).toBe(true);
  });

  it('UC09: Checking in occupies only the ticketed parking slot', () => {
    const parking = new PersonalParkingService(store);
    const start = new Date(Date.now() - 30_000);
    const end = new Date(Date.now() + 3600_000);
    const slotId = 'HUB_KTX_A_SLOT_3';
    const otherSlotId = 'HUB_KTX_A_SLOT_4';
    const ticket = parking.reserveSlotForPersonalVehicle(
      'usr-stu-1',
      slotId,
      start,
      end,
      '59-ABC-123.45',
    );

    parking.checkInParking(ticket.ticketId, 'usr-stu-1');

    expect(store.parkingTickets.get(ticket.ticketId)?.checkedInAt).toBeTruthy();
    expect(store.findById<ParkingSlot>('parkingSlots', slotId)?.status).toBe(SlotStatus.OCCUPIED);
    expect(store.findById<ParkingSlot>('parkingSlots', otherSlotId)?.status).toBe(SlotStatus.AVAILABLE);
    expect(parking.getAvailableSlots('HUB_KTX_A', start, end).some((slot) => slot.slotId === slotId)).toBe(false);
  });

  it('UC09-A3: Auto-expires unchecked-in parking ticket after 15 minutes and logs notification', () => {
    const parking = new PersonalParkingService(store);
    const start = new Date(Date.now() + 60_000);
    const pastEnd = new Date(Date.now() + 60 * 60_000);

    const ticket = parking.reserveSlotForPersonalVehicle(
      'usr-stu-1',
      'HUB_KTX_A_SLOT_4',
      start,
      pastEnd,
      '59-ABC-123.45',
    );
    const record = store.parkingTickets.get(ticket.ticketId)!;
    record.ticket.startTime = new Date(Date.now() - 20 * 60_000);
    store.save('parkingTickets', ticket.ticketId, record);
    const expiredCount = parking.expireTimedOutParkingTickets();

    expect(expiredCount).toBe(1);
    expect(store.parkingTickets.get(ticket.ticketId)?.status).toBe('EXPIRED');
    expect(store.findById<ParkingSlot>('parkingSlots', 'HUB_KTX_A_SLOT_4')?.status).toBe(SlotStatus.AVAILABLE);
    expect(store.notificationLogs.size).toBe(1);
  });

  it('UC09: Completes a checked-in parking ticket after its end time and releases the slot', () => {
    const parking = new PersonalParkingService(store);
    const slotId = 'HUB_KTX_A_SLOT_4';
    const start = new Date(Date.now() - 30_000);
    const end = new Date(Date.now() + 60 * 60_000);
    const ticket = parking.reserveSlotForPersonalVehicle(
      'usr-stu-1',
      slotId,
      start,
      end,
      '59-ABC-123.45',
    );

    parking.checkInParking(ticket.ticketId, 'usr-stu-1');
    const record = store.parkingTickets.get(ticket.ticketId)!;
    record.ticket.endTime = new Date(Date.now() - 1_000);
    store.save('parkingTickets', ticket.ticketId, record);

    parking.expireTimedOutParkingTickets();

    expect(store.parkingTickets.get(ticket.ticketId)?.status).toBe('COMPLETED');
    expect(store.findById<ParkingSlot>('parkingSlots', slotId)?.status).toBe(SlotStatus.AVAILABLE);
  });

  it('TC-M3-06 & UC06-E3: Rejects reservation for vehicle with battery <= 20% and marks NEEDS_CHARGING', () => {
    const resService = new VehicleReservationService(store);
    expect(() =>
      resService.createReservation('usr-stu-1', 'VEH_006', 'HUB_METRO', new Date(Date.now() + 3600_000)),
    ).toThrow(/cần trên 20%/i);
    expect(store.findById<SharedVehicle>('vehicles', 'VEH_006')?.status).toBe(VehicleStatus.NEEDS_CHARGING);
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
    const metroSlots = store.findAll<ParkingSlot>('parkingSlots').filter((s) => s.hubId === 'HUB_METRO');
    expect(metroSlots.every((s) => s.status === SlotStatus.AVAILABLE)).toBe(true);
  });

  it('UC07-E1 & E2: Validates OTP/GPS and reassigns spare vehicle at same Hub if lock jams', async () => {
    const resService = new VehicleReservationService(store);
    const reservation = resService.createReservation(
      'usr-stu-1',
      'VEH_001',
      'HUB_METRO',
      new Date(Date.now() + 3600_000),
    );
    const code = resService.generatePickupCode(reservation.reservationId, 'usr-stu-1');

    const fakeLock = {
      lockVehicle: async () => true,
      unlockVehicle: async (vehicleId: string) => vehicleId !== 'VEH_001',
    } as unknown as IoTLockService;

    const pickupService = new VehiclePickupService(store, undefined, fakeLock);
    const ktxALoc = new Location(10.8785, 106.8062);

    // Wrong OTP -> E1
    const badCheck = pickupService.verifyPickupDetailed(
      reservation.reservationId,
      '000000',
      ktxALoc,
      'usr-stu-1',
    );
    expect(badCheck.valid).toBe(false);

    // Valid OTP -> unlock fails on VEH_001 -> auto-reassigns VEH_002 at HUB_KTX_A
    const okCheck = pickupService.verifyPickupDetailed(
      reservation.reservationId,
      code.otpCode,
      ktxALoc,
      'usr-stu-1',
    );
    expect(okCheck.valid).toBe(true);

    const trip = await pickupService.unlockVehicleAndStartTrip(
      reservation.reservationId,
      'usr-stu-1',
    );
    expect(trip.vehicleId).toBe('VEH_002');
    expect(store.findById<SharedVehicle>('vehicles', 'VEH_001')?.status).toBe(VehicleStatus.MAINTENANCE);
    expect(store.findById<SharedVehicle>('vehicles', 'VEH_002')?.status).toBe(VehicleStatus.IN_USE);
  });

  it('rejects cancellation and pickup-code access by a different student', () => {
    const resService = new VehicleReservationService(store);
    const reservation = resService.createReservation(
      'usr-stu-1',
      'VEH_001',
      'HUB_METRO',
      new Date(Date.now() + 3600_000),
    );

    expect(resService.cancelReservation(reservation.reservationId, 'usr-stu-2')).toBe(false);
    expect(() => resService.generatePickupCode(reservation.reservationId, 'usr-stu-2')).toThrow(
      /thuộc tài khoản của bạn/i,
    );
  });

  it('relocks the vehicle when persistence fails after a successful IoT unlock', async () => {
    const reservation = new VehicleReservationService(store).createReservation(
      'usr-stu-1',
      'VEH_001',
      'HUB_METRO',
      new Date(Date.now() + 3600_000),
    );
    let relockAttempts = 0;
    const fakeLock = {
      unlockVehicle: async () => true,
      lockVehicle: async () => {
        relockAttempts += 1;
        return true;
      },
    } as unknown as IoTLockService;
    const pickupService = new VehiclePickupService(store, undefined, fakeLock);
    store.setSimulateConnectionError(true);

    await expect(
      pickupService.unlockVehicleAndStartTrip(reservation.reservationId, 'usr-stu-1'),
    ).rejects.toThrow(/Simulated DataStore connection error/);

    store.setSimulateConnectionError(false);
    expect(relockAttempts).toBe(1);
    expect(store.trips.size).toBe(0);
    expect(store.reservations.get(reservation.reservationId)?.reservation.status).toBe(
      ReservationStatus.CONFIRMED,
    );
    expect(store.findById<SharedVehicle>('vehicles', 'VEH_001')?.status).toBe(VehicleStatus.RESERVED);
  });

  it('does not create a trip when IoT cannot unlock the reserved vehicle or its spare', async () => {
    const reservation = new VehicleReservationService(store).createReservation(
      'usr-stu-1',
      'VEH_001',
      'HUB_METRO',
      new Date(Date.now() + 3600_000),
    );
    const fakeLock = {
      unlockVehicle: async () => false,
    } as unknown as IoTLockService;
    const pickupService = new VehiclePickupService(store, undefined, fakeLock);

    await expect(
      pickupService.unlockVehicleAndStartTrip(reservation.reservationId, 'usr-stu-1'),
    ).rejects.toThrow(/không thể mở khóa/i);

    expect(store.trips.size).toBe(0);
    expect(store.reservations.get(reservation.reservationId)?.reservation.status).toBe(
      ReservationStatus.CONFIRMED,
    );
    expect(store.findById<SharedVehicle>('vehicles', 'VEH_001')?.status).toBe(VehicleStatus.RESERVED);
  });

  it('persists reservations, dates, and vehicle entity references across restarts', () => {
    const dbPath = join(tmpdir(), `btl-m3-${randomUUID()}.sqlite`);
    const firstStore = new DataStore(dbPath);
    let reopenedStore: DataStore | undefined;

    try {
      SeedData.seed(firstStore);
      const reservation = new VehicleReservationService(firstStore).createReservation(
        'usr-stu-1',
        'VEH_001',
        'HUB_METRO',
        new Date(Date.now() + 3600_000),
      );
      firstStore.close();

      reopenedStore = new DataStore(dbPath);
      const persistedReservation = reopenedStore.findById<{ reservation: Reservation; pickupCode: string }>(
        'reservations',
        reservation.reservationId,
      );
      const vehicle = reopenedStore.findById<SharedVehicle>('vehicles', 'VEH_001');

      expect(persistedReservation?.reservation).toBeInstanceOf(Reservation);
      expect(persistedReservation?.reservation.startTime).toBeInstanceOf(Date);
      expect(reopenedStore.findById<Hub>('hubs', 'HUB_KTX_A')).toBeInstanceOf(Hub);
      expect(vehicle?.currentHub).toBe(reopenedStore.findById<Hub>('hubs', 'HUB_KTX_A'));
      expect(vehicle?.currentSlot).toBeInstanceOf(ParkingSlot);
    } finally {
      if (reopenedStore) reopenedStore.close();
      if (existsSync(dbPath)) unlinkSync(dbPath);
    }
  });
});
