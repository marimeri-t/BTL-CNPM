import { Router, Request, Response } from 'express';
import { Role } from '../shared_core/enums';
import { requireAuth } from '../modules/m1_account/rbacMiddleware';
import { MonitoringHubMonitor } from '../modules/m5_monitoring/MonitoringHubMonitor';
import { AlertService } from '../modules/m5_monitoring/AlertService';
import { SensorGateway } from '../modules/m5_monitoring/SensorGateway';

export class MonitoringController {
  public readonly router = Router();

  constructor(
    private readonly hubMonitor: MonitoringHubMonitor = new MonitoringHubMonitor(),
    private readonly alertService: AlertService = new AlertService(),
    private readonly sensorGateway: SensorGateway = new SensorGateway(hubMonitor),
  ) {
    // Public IoT telemetry ingest endpoint
    this.router.post('/telemetry', this.ingestTelemetry.bind(this));

    // Operator monitoring endpoints
    this.router.get('/monitoring/overview', requireAuth([Role.OPERATOR]), this.handleRefreshOverview.bind(this));
    this.router.get('/monitoring/hubs/:hubId', requireAuth([Role.OPERATOR]), this.handleLoadHubDetails.bind(this));
    this.router.get('/monitoring/alerts', requireAuth([Role.OPERATOR]), this.handleFetchAlerts.bind(this));
    this.router.post('/monitoring/alerts/:alertId/ack', requireAuth([Role.OPERATOR]), this.handleAcknowledgeAlert.bind(this));
  }

  ingestTelemetry(req: Request, res: Response): void {
    try {
      this.sensorGateway.onData(req.body);
      res.json({ success: true, message: 'Telemetry ingested' });
    } catch (err) {
      res.status(400).json({ success: false, message: (err as Error).message });
    }
  }

  handleRefreshOverview(req: Request, res: Response): void {
    const sortByLevel = req.query.sortByLevel !== 'false';
    const overview = this.hubMonitor.getNetworkOverview(sortByLevel);
    res.json({ success: true, data: overview });
  }

  handleLoadHubDetails(req: Request, res: Response): void {
    const hubId = String(req.params.hubId);
    res.json({
      success: true,
      data: {
        vehicles: this.hubMonitor.getVehicles(hubId),
        slots: this.hubMonitor.getParkingSlots(hubId),
        ports: this.hubMonitor.getChargingPorts(hubId),
      },
    });
  }

  handleFetchAlerts(_req: Request, res: Response): void {
    res.json({ success: true, data: this.alertService.getOpenAlertsSorted() });
  }

  handleAcknowledgeAlert(req: Request, res: Response): void {
    const alert = this.alertService.findAlertById(String(req.params.alertId));
    if (!alert || alert.status !== 'OPEN') {
      res.status(404).json({ success: false, message: 'Open alert not found' });
      return;
    }

    this.alertService.resolveAlert(alert);
    res.json({ success: true, message: 'Alert resolved' });
  }
}
