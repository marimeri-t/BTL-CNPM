import { Router, Response } from 'express';
import { Hub, Location, ParkingSlot, SharedVehicle, Trip } from '../shared_core/entities';
import { ReservationStatus, Role, VehicleStatus } from '../shared_core/enums';
import { AuthenticatedRequest, requireAuth } from '../modules/m1_account/rbacMiddleware';
import { HubMonitor } from '../modules/m2_search/SearchHubMonitor';
import { VehicleReservationService } from '../modules/m3_reservation/VehicleReservationService';
import { VehiclePickupService } from '../modules/m3_reservation/VehiclePickupService';
import { HubParkingService } from '../modules/m3_reservation/HubParkingService';
import { PersonalParkingService } from '../modules/m3_reservation/PersonalParkingService';
import { DataStore, StoredReservationRecord } from '../infrastructure/persistence/DataStore';
import { WebSocketBroadcaster } from '../infrastructure/integration/WebSocketBroadcaster';

export class ReservationControllers {
  public readonly router = Router();

  constructor(
    private readonly reservationService: VehicleReservationService = new VehicleReservationService(),
    private readonly pickupService: VehiclePickupService = new VehiclePickupService(),
    private readonly hubParkingService: HubParkingService = new HubParkingService(),
    private readonly personalParkingService: PersonalParkingService = new PersonalParkingService(),
    private readonly hubMonitor: HubMonitor = new HubMonitor(),
  ) {
    this.router.get('/my-active', requireAuth([Role.STUDENT]), this.getMyActiveState.bind(this));
    this.router.get('/vehicles', requireAuth([Role.STUDENT, Role.OPERATOR]), this.searchVehicles.bind(this));
    this.router.post('/vehicles/reserve', requireAuth([Role.STUDENT]), this.reserveSharedVehicle.bind(this));
    this.router.post('/vehicles/:reservationId/cancel', requireAuth([Role.STUDENT]), this.cancelReservation.bind(this));

    this.router.get('/pickup/:reservationId/code', requireAuth([Role.STUDENT]), this.requestPickupCodeDisplay.bind(this));
    this.router.post('/pickup/:reservationId/verify', requireAuth([Role.STUDENT]), this.processPickupValidation.bind(this));

    this.router.post('/return', requireAuth([Role.STUDENT]), this.initiateVehicleReturn.bind(this));

    this.router.get('/parking/slots', requireAuth([Role.STUDENT]), this.getAvailableParkingSlots.bind(this));
    this.router.post('/parking/reserve', requireAuth([Role.STUDENT]), this.reserveParkingSlot.bind(this));
    this.router.post('/parking/:ticketId/extend', requireAuth([Role.STUDENT]), this.extendParkingReservation.bind(this));
    this.router.post('/parking/:ticketId/cancel', requireAuth([Role.STUDENT]), this.cancelPersonalParking.bind(this));
  }

  getMyActiveState(req: AuthenticatedRequest, res: Response): void {
    const store = DataStore.getInstance();
    const studentId = req.user!.userId;
    const activeStatuses = new Set([
      ReservationStatus.PENDING,
      ReservationStatus.CONFIRMED,
      ReservationStatus.ACTIVE,
    ]);

    const activeRec = store
      .findAll<StoredReservationRecord>('reservations')
      .find((r) => r.reservation.studentId === studentId && activeStatuses.has(r.reservation.status));

    const activeTrip = store
      .findAll<Trip>('trips')
      .find((t) => t.studentId === studentId && t.endTime === null);

    res.json({
      success: true,
      data: {
        reservation: activeRec
          ? {
              ...activeRec.reservation,
              otpCode: activeRec.pickupCode,
              qrCode: `QR:${activeRec.reservation.reservationId}:${activeRec.pickupCode}`,
            }
          : null,
        trip: activeTrip ?? null,
      },
    });
  }

  searchVehicles(req: AuthenticatedRequest, res: Response): void {
    const hubId = String(req.query.hubId ?? 'HUB_KTX_A');
    const minBattery = Number(req.query.minBattery ?? 20);
    const vehicles = this.hubMonitor.listVehicles(hubId).filter((v) => v.isRentable(minBattery));
    res.json({ success: true, data: vehicles });
  }

  reserveSharedVehicle(req: AuthenticatedRequest, res: Response): void {
    try {
      const studentId = req.user!.userId;
      const { vehicleId, returnHubId, returnTime } = req.body;
      const reservation = this.reservationService.createReservation(
        studentId,
        vehicleId,
        returnHubId,
        new Date(returnTime ?? Date.now() + 3600_000),
      );
      WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'VEHICLE_RESERVED', vehicleId });
      res.status(201).json({ success: true, data: reservation });
    } catch (err) {
      res.status(409).json({ success: false, message: (err as Error).message });
    }
  }

  cancelReservation(req: AuthenticatedRequest, res: Response): void {
    const ok = this.reservationService.cancelReservation(String(req.params.reservationId));
    if (ok) WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'RESERVATION_CANCELLED' });
    res.json({ success: ok, message: ok ? 'Reservation cancelled' : 'Cannot cancel reservation' });
  }

  requestPickupCodeDisplay(req: AuthenticatedRequest, res: Response): void {
    try {
      const dto = this.reservationService.generatePickupCode(String(req.params.reservationId));
      res.json({ success: true, data: dto });
    } catch (err) {
      res.status(404).json({ success: false, message: (err as Error).message });
    }
  }

  async processPickupValidation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const reservationId = String(req.params.reservationId);
      const { code, latitude, longitude } = req.body;

      let checkLat = latitude;
      let checkLng = longitude;
      if (checkLat === undefined || checkLng === undefined) {
        const store = DataStore.getInstance();
        const rec = store.findById<StoredReservationRecord>('reservations', reservationId);
        const vehicle = rec ? store.findById<SharedVehicle>('vehicles', rec.reservation.vehicleId) : undefined;
        checkLat = vehicle?.currentHub?.location.latitude ?? 10.8785;
        checkLng = vehicle?.currentHub?.location.longitude ?? 106.8062;
      }

      const valid = this.pickupService.verifyPickupCodeAndLocation(
        reservationId,
        code,
        new Location(Number(checkLat), Number(checkLng)),
      );
      if (!valid) {
        res.status(400).json({ success: false, message: 'Mã OTP không đúng, đã hết hạn hoặc ngoài phạm vi Hub' });
        return;
      }
      const trip = await this.pickupService.unlockVehicleAndStartTrip(reservationId);
      WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'VEHICLE_PICKUP', tripId: trip.tripId });
      res.json({ success: true, data: trip });
    } catch (err) {
      res.status(400).json({ success: false, message: (err as Error).message });
    }
  }

  async initiateVehicleReturn(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { vehicleId, hubId, parkingSlotId, chargingPortId, latitude, longitude } = req.body;
      const store = DataStore.getInstance();
      const targetHub = store.findById<Hub>('hubs', hubId);
      if (!targetHub) {
        res.status(404).json({ success: false, message: 'Không tìm thấy Hub trả xe' });
        return;
      }

      // If client provides GPS, verify proximity; otherwise simulate arrival at targetHub for demo
      if (latitude !== undefined && longitude !== undefined) {
        const dist = new Location(Number(latitude), Number(longitude)).distanceTo(targetHub.location);
        if (dist > 0.5) {
          res.status(400).json({ success: false, message: 'Xe chưa nằm trong bán kính Hub trả xe' });
          return;
        }
      }

      const slot = parkingSlotId
        ? { slotId: parkingSlotId }
        : this.hubParkingService.findAndLockAvailableSlot(hubId, new Date());
      if (!slot) {
        res.status(409).json({ success: false, message: 'Không còn chỗ đỗ trống tại Hub trả xe' });
        return;
      }

      await this.hubParkingService.lockVehicle(vehicleId, slot.slotId);
      const isCharging = this.hubParkingService.checkCharging(vehicleId, chargingPortId);
      const nextStatus = isCharging ? VehicleStatus.CHARGING : VehicleStatus.AVAILABLE;

      store.withTransaction(() => {
        const vehicle = store.findById<SharedVehicle>('vehicles', vehicleId);
        if (vehicle) {
          const targetSlot = store.findById<ParkingSlot>('parkingSlots', slot.slotId) ?? null;
          vehicle.status = nextStatus;
          vehicle.currentHub = targetHub;
          vehicle.currentSlot = targetSlot;
          vehicle.lastUpdated = new Date();
          store.save('vehicles', vehicleId, vehicle);
        }

        // Complete active reservation & trip for this student/vehicle
        const studentId = req.user!.userId;
        for (const rec of store.findAll<StoredReservationRecord>('reservations')) {
          if (
            rec.reservation.studentId === studentId &&
            rec.reservation.vehicleId === vehicleId &&
            (rec.reservation.status === ReservationStatus.ACTIVE ||
              rec.reservation.status === ReservationStatus.CONFIRMED)
          ) {
            rec.reservation.status = ReservationStatus.COMPLETED;
            store.save('reservations', rec.reservation.reservationId, rec);
          }
        }

        for (const trip of store.findAll<Trip>('trips')) {
          if (trip.studentId === studentId && trip.vehicleId === vehicleId && trip.endTime === null) {
            trip.endHubId = hubId;
            trip.endTime = new Date();
            store.save('trips', trip.tripId, trip);
          }
        }
      });

      WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'VEHICLE_RETURNED', vehicleId, hubId });
      res.json({ success: true, message: 'Trả xe thành công', data: { nextStatus, slotId: slot.slotId } });
    } catch (err) {
      res.status(400).json({ success: false, message: (err as Error).message });
    }
  }

  getAvailableParkingSlots(req: AuthenticatedRequest, res: Response): void {
    const hubId = String(req.query.hubId ?? 'HUB_KTX_A');
    const slots = this.personalParkingService.getAvailableSlots(hubId);
    res.json({ success: true, data: slots });
  }

  reserveParkingSlot(req: AuthenticatedRequest, res: Response): void {
    try {
      const { slotId, startTime, endTime } = req.body;
      const ticket = this.personalParkingService.reserveSlotForPersonalVehicle(
        req.user!.userId,
        slotId,
        new Date(startTime ?? Date.now()),
        new Date(endTime ?? Date.now() + 2 * 3600_000),
      );
      WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'PARKING_RESERVED', slotId });
      res.status(201).json({ success: true, data: ticket });
    } catch (err) {
      res.status(409).json({ success: false, message: (err as Error).message });
    }
  }

  extendParkingReservation(req: AuthenticatedRequest, res: Response): void {
    try {
      const ticket = this.personalParkingService.extendParkingTime(
        String(req.params.ticketId),
        Number(req.body.extraMinutes ?? 30),
      );
      res.json({ success: true, data: ticket });
    } catch (err) {
      res.status(404).json({ success: false, message: (err as Error).message });
    }
  }

  cancelPersonalParking(req: AuthenticatedRequest, res: Response): void {
    const ok = this.personalParkingService.cancelPersonalParking(String(req.params.ticketId));
    if (ok) WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'PARKING_CANCELLED' });
    res.json({ success: ok });
  }
}
