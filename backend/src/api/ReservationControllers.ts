import { Router, Response } from 'express';
import { Hub, Location, ParkingSlot, SharedVehicle } from '../shared_core/entities';
import { Role, VehicleStatus } from '../shared_core/enums';
import { AuthenticatedRequest, requireAuth } from '../modules/m1_account/rbacMiddleware';
import { HubMonitor } from '../modules/m2_search/SearchHubMonitor';
import { VehicleReservationService } from '../modules/m3_reservation/VehicleReservationService';
import { VehiclePickupService } from '../modules/m3_reservation/VehiclePickupService';
import { HubParkingService } from '../modules/m3_reservation/HubParkingService';
import { PersonalParkingService } from '../modules/m3_reservation/PersonalParkingService';
import { DataStore } from '../infrastructure/persistence/DataStore';

export class ReservationControllers {
  public readonly router = Router();

  constructor(
    private readonly reservationService: VehicleReservationService = new VehicleReservationService(),
    private readonly pickupService: VehiclePickupService = new VehiclePickupService(),
    private readonly hubParkingService: HubParkingService = new HubParkingService(),
    private readonly personalParkingService: PersonalParkingService = new PersonalParkingService(),
    private readonly hubMonitor: HubMonitor = new HubMonitor(),
  ) {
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
      res.status(201).json({ success: true, data: reservation });
    } catch (err) {
      res.status(409).json({ success: false, message: (err as Error).message });
    }
  }

  cancelReservation(req: AuthenticatedRequest, res: Response): void {
    const ok = this.reservationService.cancelReservation(String(req.params.reservationId));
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
      const valid = this.pickupService.verifyPickupCodeAndLocation(
        reservationId,
        code,
        new Location(latitude ?? 10.8785, longitude ?? 106.8062),
      );
      if (!valid) {
        res.status(400).json({ success: false, message: 'Invalid pickup code, expired, or out of Hub range' });
        return;
      }
      const trip = await this.pickupService.unlockVehicleAndStartTrip(reservationId);
      res.json({ success: true, data: trip });
    } catch (err) {
      res.status(400).json({ success: false, message: (err as Error).message });
    }
  }

  async initiateVehicleReturn(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { vehicleId, hubId, parkingSlotId, chargingPortId } = req.body;
      const nearHub = await this.hubParkingService.checkVehicleLocation(vehicleId, hubId);
      if (!nearHub) {
        res.status(400).json({ success: false, message: 'Vehicle is not within return Hub GPS range' });
        return;
      }

      const slot = parkingSlotId
        ? { slotId: parkingSlotId }
        : this.hubParkingService.findAndLockAvailableSlot(hubId, new Date());
      if (!slot) {
        res.status(409).json({ success: false, message: 'No available parking slot at return Hub' });
        return;
      }

      await this.hubParkingService.lockVehicle(vehicleId, slot.slotId);
      const isCharging = this.hubParkingService.checkCharging(vehicleId, chargingPortId);
      const nextStatus = isCharging ? VehicleStatus.CHARGING : VehicleStatus.AVAILABLE;

      const store = DataStore.getInstance();
      const vehicle = store.findById<SharedVehicle>('vehicles', vehicleId);
      if (vehicle) {
        const targetHub = store.findById<Hub>('hubs', hubId) ?? null;
        const targetSlot = store.findById<ParkingSlot>('parkingSlots', slot.slotId) ?? null;
        vehicle.status = nextStatus;
        vehicle.currentHub = targetHub;
        vehicle.currentSlot = targetSlot;
        vehicle.lastUpdated = new Date();
        store.save('vehicles', vehicleId, vehicle);
      }

      res.json({ success: true, message: 'Vehicle returned successfully', data: { nextStatus, slotId: slot.slotId } });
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
    res.json({ success: ok });
  }
}
