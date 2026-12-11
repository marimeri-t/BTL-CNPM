import { Router, Response } from 'express';
import { Role } from '../shared_core/enums';
import { AuthenticatedRequest, requireAuth } from '../modules/m1_account/rbacMiddleware';
import { HubChargingService } from '../modules/m4_charging_register/HubChargingService';
import { WebSocketBroadcaster } from '../infrastructure/integration/WebSocketBroadcaster';

export class ChargingScheduleController {
  public readonly router = Router();

  constructor(private readonly chargingService: HubChargingService = new HubChargingService()) {
    this.router.get('/ports', requireAuth([Role.STUDENT]), this.searchAvailablePorts.bind(this));
    this.router.post('/calculate', requireAuth([Role.STUDENT]), this.calculateChargingTime.bind(this));
    this.router.post('/register', requireAuth([Role.STUDENT]), this.confirmScheduleRegistration.bind(this));
    this.router.post('/schedules/:scheduleId/cancel', requireAuth([Role.STUDENT]), this.cancelSchedule.bind(this));
  }

  searchAvailablePorts(req: AuthenticatedRequest, res: Response): void {
    const hubId = String(req.query.hubId ?? 'HUB_KTX_A');
    const portType = req.query.portType ? String(req.query.portType) : undefined;
    const ports = this.chargingService.findAvailablePorts(hubId, portType);
    res.json({ success: true, data: ports });
  }

  calculateChargingTime(req: AuthenticatedRequest, res: Response): void {
    try {
      const { currentBattery, targetBattery, portId } = req.body;
      const durationMinutes = this.chargingService.calculateChargingDurationMinutes(
        Number(currentBattery),
        Number(targetBattery),
        String(portId),
      );
      res.json({ success: true, data: { durationMinutes } });
    } catch (err) {
      res.status(400).json({ success: false, message: (err as Error).message });
    }
  }

  confirmScheduleRegistration(req: AuthenticatedRequest, res: Response): void {
    try {
      const { vehicleId, hubId, portId, startTime, currentBattery, targetBattery } = req.body;
      const durationMinutes = this.chargingService.calculateChargingDurationMinutes(
        Number(currentBattery ?? 20),
        Number(targetBattery ?? 90),
        String(portId),
      );
      const schedule = this.chargingService.registerChargingSchedule(
        req.user!.userId,
        vehicleId ?? 'PERSONAL_EV',
        hubId,
        portId,
        new Date(startTime ?? Date.now() + 60_000),
        durationMinutes,
      );
      WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'CHARGING_REGISTERED', portId, hubId });
      res.status(201).json({
        success: true,
        data: {
          schedule,
          qrCode: `CHARGE_QR:${schedule.scheduleId}:${schedule.portId}`,
        },
      });
    } catch (err) {
      res.status(409).json({ success: false, message: (err as Error).message });
    }
  }
  cancelSchedule(req: AuthenticatedRequest, res: Response): void {
    try {
      const scheduleId = String(req.params.scheduleId);
      const reason = req.body?.reason ? String(req.body.reason) : undefined;
      const schedule = this.chargingService.cancelChargingSchedule(req.user!.userId, scheduleId, reason);
      WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'CHARGING_CANCELLED', portId: schedule.portId });
      res.json({
        success: true,
        message: 'Đã hủy lịch sạc.',
        data: { scheduleId: schedule.scheduleId, status: 'CANCELLED' },
      });
    } catch (err) {
      res.status(409).json({ success: false, message: (err as Error).message });
    }
  }
}
