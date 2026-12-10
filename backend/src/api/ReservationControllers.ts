import { Router, Response } from 'express';
import { ChargingPort, Hub, Location, ParkingSlot, SharedVehicle, Trip } from '../shared_core/entities';
import { PortStatus, ReservationStatus, Role, SlotStatus, VehicleStatus } from '../shared_core/enums';
import { AuthenticatedRequest, requireAuth } from '../modules/m1_account/rbacMiddleware';
import { HubMonitor } from '../modules/m2_search/SearchHubMonitor';
import { VehicleReservationService } from '../modules/m3_reservation/VehicleReservationService';
import { VehiclePickupService } from '../modules/m3_reservation/VehiclePickupService';
import { HubParkingService } from '../modules/m3_reservation/HubParkingService';
import { PersonalParkingService } from '../modules/m3_reservation/PersonalParkingService';
import { IoTIntegrationError } from '../infrastructure/integration/IoTLockService';
import { DataStore, StoredParkingTicketRecord, StoredReservationRecord } from '../infrastructure/persistence/DataStore';
import { WebSocketBroadcaster } from '../infrastructure/integration/WebSocketBroadcaster';
import { hasSlotSchedule } from '../modules/m3_reservation/parkingSlotAvailability';
import {
  MIN_RENTAL_BATTERY_LEVEL,
  PERSONAL_PARKING_CHECKIN_HOLD_MS,
} from '../modules/m3_reservation/reservationRules';

function isValidCoordinates(latitude: unknown, longitude: unknown): boolean {
  const lat = Number(latitude);
  const lng = Number(longitude);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

export class ReservationControllers {
  public readonly router = Router();

  constructor(
    private readonly reservationService: VehicleReservationService = new VehicleReservationService(),
    private readonly pickupService: VehiclePickupService = new VehiclePickupService(),
    private readonly hubParkingService: HubParkingService = new HubParkingService(),
    private readonly personalParkingService: PersonalParkingService = new PersonalParkingService(),
    private readonly hubMonitor: HubMonitor = new HubMonitor(),
  ) {
    this.router.get('/hubs', requireAuth([Role.STUDENT, Role.OPERATOR]), this.listHubs.bind(this));
    this.router.get('/my-active', requireAuth([Role.STUDENT]), this.getMyActiveState.bind(this));
    this.router.get('/vehicles', requireAuth([Role.STUDENT, Role.OPERATOR]), this.searchVehicles.bind(this));
    this.router.post('/vehicles/reserve', requireAuth([Role.STUDENT]), this.reserveSharedVehicle.bind(this));
    this.router.post('/vehicles/:reservationId/cancel', requireAuth([Role.STUDENT]), this.cancelReservation.bind(this));

    this.router.get('/pickup/:reservationId/code', requireAuth([Role.STUDENT]), this.requestPickupCodeDisplay.bind(this));
    this.router.post('/pickup/:reservationId/verify', requireAuth([Role.STUDENT]), this.processPickupValidation.bind(this));

    this.router.post('/return', requireAuth([Role.STUDENT]), this.initiateVehicleReturn.bind(this));

    this.router.get('/parking/slots', requireAuth([Role.STUDENT]), this.getAvailableParkingSlots.bind(this));
    this.router.post('/parking/reserve', requireAuth([Role.STUDENT]), this.reserveParkingSlot.bind(this));
    this.router.post('/parking/:ticketId/checkin', requireAuth([Role.STUDENT]), this.checkInPersonalParking.bind(this));
    this.router.post('/parking/:ticketId/extend', requireAuth([Role.STUDENT]), this.extendParkingReservation.bind(this));
    this.router.post('/parking/:ticketId/cancel', requireAuth([Role.STUDENT]), this.cancelPersonalParking.bind(this));
  }

  listHubs(_req: AuthenticatedRequest, res: Response): void {
    const store = DataStore.getInstance();
    const vehicles = store.findAll<SharedVehicle>('vehicles');
    const slots = store.findAll<ParkingSlot>('parkingSlots');
    const hubs = store
      .findAll<Hub>('hubs')
      .filter((h) => h.isAvailable)
      .map((h) => ({
        hubId: h.hubId,
        name: h.name,
        isAvailable: h.isAvailable,
        location: {
          latitude: h.location.latitude,
          longitude: h.location.longitude,
        },
        availableVehicles: vehicles.filter(
          (v) =>
            v.currentHub?.hubId === h.hubId && v.isRentable(MIN_RENTAL_BATTERY_LEVEL),
        ).length,
        availableSlots: slots.filter(
          (s) => s.hubId === h.hubId && s.status === SlotStatus.AVAILABLE,
        ).length,
      }));
    res.json({ success: true, data: hubs });
  }

  private buildParkingTicketPayload(rec: StoredParkingTicketRecord) {
    const store = DataStore.getInstance();
    const slot = store.findById<ParkingSlot>('parkingSlots', rec.ticket.slotId);
    const hub = slot ? store.findById<Hub>('hubs', slot.hubId) : undefined;
    const holdExpiresAt = new Date(
      rec.ticket.startTime.getTime() + PERSONAL_PARKING_CHECKIN_HOLD_MS,
    ).toISOString();
    return {
      ...rec.ticket,
      hubId: slot?.hubId ?? '',
      hubName: hub?.name ?? slot?.hubId ?? '',
      pinCode: rec.pinCode,
      status: rec.status,
      checkedInAt: rec.checkedInAt ?? null,
      holdExpiresAt,
    };
  }

  getMyActiveState(req: AuthenticatedRequest, res: Response): void {
    this.personalParkingService.expireTimedOutParkingTickets();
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

    const activeParkingRec = store
      .findAll<StoredParkingTicketRecord>('parkingTickets')
      .find((p) => p.ticket.studentId === studentId && p.status === 'CONFIRMED');

    const resVehicle = activeRec
      ? store.findById<SharedVehicle>('vehicles', activeRec.reservation.vehicleId)
      : undefined;
    const resReturnHub = activeRec
      ? store.findById<Hub>('hubs', activeRec.reservation.returnHubId)
      : undefined;

    const tripVehicle = activeTrip
      ? store.findById<SharedVehicle>('vehicles', activeTrip.vehicleId)
      : undefined;
    const tripStartHub = activeTrip
      ? store.findById<Hub>('hubs', activeTrip.startHubId)
      : undefined;

    res.json({
      success: true,
      data: {
        reservation: activeRec
          ? {
              ...activeRec.reservation,
              otpCode: activeRec.pickupCode,
              qrCode: `QR:${activeRec.reservation.reservationId}:${activeRec.pickupCode}`,
              vehicleName: resVehicle?.name ?? activeRec.reservation.vehicleId,
              licensePlate: resVehicle?.licensePlate ?? '',
              batteryLevel: resVehicle?.batteryLevel ?? 0,
              originHubId: resVehicle?.currentHub?.hubId ?? '',
              originHubName: resVehicle?.currentHub?.name ?? '',
              originSlotId: resVehicle?.currentSlot?.slotId ?? null,
              returnHubName: resReturnHub?.name ?? activeRec.reservation.returnHubId,
            }
          : null,
        trip: activeTrip
          ? {
              ...activeTrip,
              vehicleName: tripVehicle?.name ?? activeTrip.vehicleId,
              licensePlate: tripVehicle?.licensePlate ?? '',
              batteryLevel: tripVehicle?.batteryLevel ?? 0,
              startHubName: tripStartHub?.name ?? activeTrip.startHubId,
              returnHubId: activeRec?.reservation.returnHubId ?? '',
              returnHubName: resReturnHub?.name ?? activeRec?.reservation.returnHubId ?? '',
              returnSlotId: activeRec?.reservation.returnSlotId ?? null,
              returnTime: activeRec?.reservation.returnTime ?? null,
            }
          : null,
        parkingTicket: activeParkingRec ? this.buildParkingTicketPayload(activeParkingRec) : null,
      },
    });
  }

  searchVehicles(req: AuthenticatedRequest, res: Response): void {
    const hubId = String(req.query.hubId ?? '');
    const minBattery = Number(req.query.minBattery ?? MIN_RENTAL_BATTERY_LEVEL);
    if (!hubId || !Number.isFinite(minBattery) || minBattery < 0 || minBattery > 100) {
      res.status(400).json({ success: false, message: 'Hub hoặc ngưỡng pin không hợp lệ.' });
      return;
    }
    const effectiveMinBattery = Math.max(minBattery, MIN_RENTAL_BATTERY_LEVEL);
    const vehicles = this.hubMonitor
      .listVehicles(hubId)
      .filter((v) => v.isRentable(effectiveMinBattery));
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
        new Date(returnTime),
      );
      WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'VEHICLE_RESERVED', vehicleId });
      res.status(201).json({ success: true, data: reservation });
    } catch (err) {
      res.status(409).json({ success: false, message: (err as Error).message });
    }
  }

  cancelReservation(req: AuthenticatedRequest, res: Response): void {
    const ok = this.reservationService.cancelReservation(
      String(req.params.reservationId),
      req.user!.userId,
    );
    if (ok) WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'RESERVATION_CANCELLED' });
    res.status(ok ? 200 : 404).json({
      success: ok,
      message: ok ? 'Reservation cancelled' : 'Không tìm thấy đơn đặt còn hiệu lực thuộc tài khoản của bạn.',
    });
  }

  requestPickupCodeDisplay(req: AuthenticatedRequest, res: Response): void {
    try {
      const dto = this.reservationService.generatePickupCode(
        String(req.params.reservationId),
        req.user!.userId,
      );
      res.json({ success: true, data: dto });
    } catch (err) {
      res.status(404).json({ success: false, message: (err as Error).message });
    }
  }

  async processPickupValidation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const reservationId = String(req.params.reservationId);
      const { code, latitude, longitude } = req.body;
      if (typeof code !== 'string' || !/^\d{6}$/.test(code)) {
        res.status(400).json({ success: false, message: 'Mã OTP phải gồm đúng 6 chữ số.' });
        return;
      }
      if (!isValidCoordinates(latitude, longitude)) {
        res.status(400).json({
          success: false,
          message: 'Cần cho phép định vị và gửi tọa độ hợp lệ để xác minh nhận xe.',
        });
        return;
      }
      const check = this.pickupService.verifyPickupDetailed(
        reservationId,
        code,
        new Location(Number(latitude), Number(longitude)),
        req.user!.userId,
      );
      if (!check.valid) {
        res.status(400).json({
          success: false,
          message: check.reason || 'Mã xác thực không hợp lệ hoặc đã hết hạn.',
        });
        return;
      }
      const trip = await this.pickupService.unlockVehicleAndStartTrip(reservationId, req.user!.userId);
      WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'VEHICLE_PICKUP', tripId: trip.tripId });
      res.json({ success: true, data: trip });
    } catch (err) {
      const status = err instanceof IoTIntegrationError ? 503 : 400;
      res.status(status).json({ success: false, message: (err as Error).message });
    }
  }

  async initiateVehicleReturn(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { vehicleId, hubId, parkingSlotId, chargingPortId, latitude, longitude } = req.body;
      const store = DataStore.getInstance();
      const studentId = req.user!.userId;
      const targetHub = store.findById<Hub>('hubs', hubId);
      if (!targetHub) {
        res.status(404).json({ success: false, message: 'Không tìm thấy Hub trả xe' });
        return;
      }

      if (!isValidCoordinates(latitude, longitude)) {
        res.status(400).json({
          success: false,
          message: 'Cần cho phép định vị và gửi tọa độ hợp lệ để xác minh trả xe.',
        });
        return;
      }
      const userLocation = new Location(Number(latitude), Number(longitude));
      if (userLocation.distanceTo(targetHub.location) > 0.5) {
        res.status(400).json({
          success: false,
          message: 'Bạn đang ở ngoài khu vực Hub quy định. Vui lòng đưa xe vào đúng vạch đỗ.',
        });
        return;
      }

      const activeTrip = store
        .findAll<Trip>('trips')
        .find(
          (trip) =>
            trip.studentId === studentId &&
            trip.vehicleId === vehicleId &&
            trip.endTime === null,
        );
      if (!activeTrip) {
        res.status(404).json({ success: false, message: 'Không tìm thấy chuyến đi đang hoạt động của bạn.' });
        return;
      }

      const activeRec = store
        .findAll<StoredReservationRecord>('reservations')
        .find(
          (rec) =>
            rec.reservation.studentId === studentId &&
            rec.reservation.vehicleId === vehicleId &&
            rec.reservation.status === ReservationStatus.ACTIVE,
        );
      if (!activeRec) {
        res.status(409).json({ success: false, message: 'Không tìm thấy đơn đặt xe đang sử dụng phương tiện này.' });
        return;
      }

      const vehicle = store.findById<SharedVehicle>('vehicles', vehicleId);
      if (!vehicle) {
        res.status(404).json({ success: false, message: 'Không tìm thấy phương tiện.' });
        return;
      }

      let chargingPort: ChargingPort | undefined;
      let previousChargingPortStatus: PortStatus | null = null;
      if (chargingPortId) {
        if (!this.hubParkingService.checkCharging(vehicleId, hubId, chargingPortId)) {
          res.status(409).json({
            success: false,
            message: 'Cổng sạc không tồn tại tại Hub này hoặc hiện không khả dụng.',
          });
          return;
        }
        chargingPort = store.findById<ChargingPort>('chargingPorts', chargingPortId);
        previousChargingPortStatus = chargingPort?.status ?? null;
      }

      let slot: { slotId: string } | null = null;
      let previousSlotStatus: SlotStatus | null = null;
      if (parkingSlotId) {
        const requestedSlot = store.findById<ParkingSlot>('parkingSlots', parkingSlotId);
        if (
          !requestedSlot ||
          requestedSlot.hubId !== hubId ||
          (requestedSlot.status !== SlotStatus.AVAILABLE &&
            !(
              requestedSlot.status === SlotStatus.RESERVED &&
              requestedSlot.slotId === activeRec.reservation.returnSlotId
            ))
        ) {
          res.status(409).json({ success: false, message: 'Ô đỗ không hợp lệ hoặc không khả dụng tại Hub này.' });
          return;
        }
        previousSlotStatus = requestedSlot.status;
        requestedSlot.updateState(SlotStatus.RESERVED, new Date());
        store.save('parkingSlots', requestedSlot.slotId, requestedSlot);
        slot = requestedSlot;
      } else if (
        activeRec &&
        activeRec.reservation.returnHubId === hubId &&
        activeRec.reservation.returnSlotId
      ) {
        const reservedSlot = store.findById<ParkingSlot>(
          'parkingSlots',
          activeRec.reservation.returnSlotId,
        );
        if (reservedSlot && reservedSlot.status === SlotStatus.RESERVED) {
          previousSlotStatus = SlotStatus.RESERVED;
          slot = reservedSlot;
        }
      }

      if (!slot) {
        slot = this.hubParkingService.findAndLockAvailableSlot(hubId, new Date());
        if (slot) previousSlotStatus = SlotStatus.AVAILABLE;
      }

      if (!slot) {
        res.status(409).json({
          success: false,
          message: 'Hub hiện đã hết chỗ đỗ. Vui lòng di chuyển đến Hub lân cận.',
        });
        return;
      }

      if (chargingPort) {
        chargingPort.updateStatus(PortStatus.RESERVED);
        store.save('chargingPorts', chargingPort.portId, chargingPort);
      }

      const restoreSlot = () => {
        const reservedSlot = store.findById<ParkingSlot>('parkingSlots', slot!.slotId);
        if (reservedSlot && previousSlotStatus) {
          reservedSlot.updateState(previousSlotStatus, new Date());
          store.save('parkingSlots', reservedSlot.slotId, reservedSlot);
        }
        if (chargingPort && previousChargingPortStatus) {
          const currentPort = store.findById<ChargingPort>('chargingPorts', chargingPort.portId);
          if (currentPort) {
            currentPort.updateStatus(previousChargingPortStatus);
            store.save('chargingPorts', currentPort.portId, currentPort);
          }
        }
      };
      try {
        const locked = await this.hubParkingService.lockVehicle(vehicleId, slot.slotId);
        if (!locked) {
          restoreSlot();
          res.status(503).json({ success: false, message: 'Thiết bị IoT không xác nhận khóa xe; chưa ghi nhận trả xe.' });
          return;
        }
      } catch (error) {
        restoreSlot();
        const message = error instanceof Error ? error.message : 'Không thể xác nhận trạng thái khóa IoT.';
        res.status(503).json({ success: false, message });
        return;
      }

      const isCharging = Boolean(chargingPort);
      const nextStatus = isCharging ? VehicleStatus.CHARGING : VehicleStatus.AVAILABLE;

      try {
        store.withTransaction(() => {
          const currentVehicle = store.findById<SharedVehicle>('vehicles', vehicleId);
          const targetSlot = store.findById<ParkingSlot>('parkingSlots', slot!.slotId) ?? null;
          if (!currentVehicle || !targetSlot) {
            throw new Error('Phương tiện hoặc ô đỗ đã thay đổi trong lúc xử lý trả xe.');
          }
          targetSlot.updateState(SlotStatus.OCCUPIED, new Date());
          store.save('parkingSlots', targetSlot.slotId, targetSlot);
          currentVehicle.status = nextStatus;
          currentVehicle.currentHub = targetHub;
          currentVehicle.currentSlot = targetSlot;
          currentVehicle.lastUpdated = new Date();
          store.save('vehicles', vehicleId, currentVehicle);
          if (chargingPort) {
            const currentPort = store.findById<ChargingPort>('chargingPorts', chargingPort.portId);
            if (!currentPort || currentPort.status !== PortStatus.RESERVED || currentPort.hubId !== hubId) {
              throw new Error('Cổng sạc đã được sử dụng hoặc không còn thuộc Hub này.');
            }
            currentPort.updateStatus(PortStatus.ACTIVE);
            store.save('chargingPorts', currentPort.portId, currentPort);
          }

          for (const rec of store.findAll<StoredReservationRecord>('reservations')) {
            if (rec.reservation.reservationId === activeRec.reservation.reservationId) {
              rec.reservation.status = ReservationStatus.COMPLETED;
              store.save('reservations', rec.reservation.reservationId, rec);
            }
          }

          const currentTrip = store.findById<Trip>('trips', activeTrip.tripId);
          if (!currentTrip || currentTrip.endTime !== null) {
            throw new Error('Chuyến đi đã được kết thúc bởi thao tác khác.');
          }
          currentTrip.endHubId = hubId;
          currentTrip.endTime = new Date();
          store.save('trips', currentTrip.tripId, currentTrip);

          if (
            activeRec.reservation.returnSlotId &&
            activeRec.reservation.returnSlotId !== slot!.slotId
          ) {
            const oldSlot = store.findById<ParkingSlot>(
              'parkingSlots',
              activeRec.reservation.returnSlotId,
            );
            if (oldSlot && oldSlot.status === SlotStatus.RESERVED) {
              const stillScheduled = hasSlotSchedule(
                oldSlot.slotId,
                store.findAll<StoredReservationRecord>('reservations'),
                store.findAll<StoredParkingTicketRecord>('parkingTickets'),
              );
              oldSlot.updateState(
                stillScheduled ? SlotStatus.RESERVED : SlotStatus.AVAILABLE,
                new Date(),
              );
              store.save('parkingSlots', oldSlot.slotId, oldSlot);
            }
          }
        });
      } catch (error) {
        let restoreError: unknown;
        try {
          restoreSlot();
        } catch (cleanupError) {
          restoreError = cleanupError;
        }
        try {
          const unlocked = await this.hubParkingService.unlockVehicle(vehicleId, slot.slotId);
          if (!unlocked) {
            throw new IoTIntegrationError('Không thể mở khóa lại xe sau lỗi ghi nhận trả xe.');
          }
        } catch (compensationError) {
          throw new IoTIntegrationError(
            'Đã khóa xe nhưng không thể ghi nhận trạng thái trả xe hoặc mở khóa lại; cần kiểm tra thiết bị.',
            { cause: compensationError },
          );
        }
        if (restoreError) {
          throw new Error('Không thể khôi phục trạng thái ô đỗ hoặc cổng sạc sau lỗi trả xe.', {
            cause: restoreError,
          });
        }
        throw error;
      }

      WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'VEHICLE_RETURNED', vehicleId, hubId });
      res.json({ success: true, message: 'Trả xe thành công', data: { nextStatus, slotId: slot.slotId } });
    } catch (err) {
      res.status(err instanceof IoTIntegrationError ? 503 : 400).json({
        success: false,
        message: (err as Error).message,
      });
    }
  }

  getAvailableParkingSlots(req: AuthenticatedRequest, res: Response): void {
    const hubId = String(req.query.hubId ?? '');
    if (!hubId) {
      res.status(400).json({ success: false, message: 'Cần chọn Hub để tìm ô đỗ.' });
      return;
    }
    const startParam = req.query.startTime ? new Date(String(req.query.startTime)) : undefined;
    const endParam = req.query.endTime ? new Date(String(req.query.endTime)) : undefined;
    if (
      Boolean(startParam) !== Boolean(endParam) ||
      (startParam &&
        endParam &&
        (Number.isNaN(startParam.getTime()) ||
          Number.isNaN(endParam.getTime()) ||
          endParam <= startParam))
    ) {
      res.status(400).json({ success: false, message: 'Khung thời gian tìm chỗ đỗ không hợp lệ.' });
      return;
    }

    const slots = this.personalParkingService.getAvailableSlots(
      hubId,
      startParam,
      endParam,
    );
    res.json({ success: true, data: slots });
  }

  reserveParkingSlot(req: AuthenticatedRequest, res: Response): void {
    try {
      const { slotId, startTime, endTime, licensePlate } = req.body;
      const ticket = this.personalParkingService.reserveSlotForPersonalVehicle(
        req.user!.userId,
        slotId,
        new Date(startTime),
        new Date(endTime),
        typeof licensePlate === 'string' ? licensePlate : '',
      );
      const rec = DataStore.getInstance().findById<StoredParkingTicketRecord>('parkingTickets', ticket.ticketId);
      if (!rec) throw new Error('Không thể tải dữ liệu vé đỗ vừa tạo.');
      WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'PARKING_RESERVED', slotId });
      res.status(201).json({
        success: true,
        data: this.buildParkingTicketPayload(rec),
      });
    } catch (err) {
      res.status(409).json({ success: false, message: (err as Error).message });
    }
  }

  checkInPersonalParking(req: AuthenticatedRequest, res: Response): void {
    try {
      const ticket = this.personalParkingService.checkInParking(
        String(req.params.ticketId),
        req.user!.userId,
      );
      const rec = DataStore.getInstance().findById<StoredParkingTicketRecord>('parkingTickets', ticket.ticketId);
      if (!rec) throw new Error('Không thể tải dữ liệu vé đỗ sau khi check-in.');
      WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'PARKING_CHECKIN', slotId: ticket.slotId });
      res.json({
        success: true,
        data: this.buildParkingTicketPayload(rec),
      });
    } catch (err) {
      res.status(400).json({ success: false, message: (err as Error).message });
    }
  }

  extendParkingReservation(req: AuthenticatedRequest, res: Response): void {
    try {
      const ticket = this.personalParkingService.extendParkingTime(
        String(req.params.ticketId),
        req.user!.userId,
        Number(req.body.extraMinutes ?? 30),
      );
      const rec = DataStore.getInstance().findById<StoredParkingTicketRecord>('parkingTickets', ticket.ticketId);
      if (!rec) throw new Error('Không thể tải dữ liệu vé đỗ sau khi gia hạn.');
      res.json({
        success: true,
        data: this.buildParkingTicketPayload(rec),
      });
    } catch (err) {
      const msg = (err as Error).message;
      const status = msg.includes('Không tìm thấy') ? 404 : 409;
      res.status(status).json({ success: false, message: msg });
    }
  }

  cancelPersonalParking(req: AuthenticatedRequest, res: Response): void {
    const ok = this.personalParkingService.cancelPersonalParking(
      String(req.params.ticketId),
      req.user!.userId,
    );
    if (ok) WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'PARKING_CANCELLED' });
    res.status(ok ? 200 : 404).json({ success: ok });
  }
}
