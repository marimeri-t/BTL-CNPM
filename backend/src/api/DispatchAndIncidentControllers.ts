import { Router, Request, Response } from 'express';
import { DataStore } from '../infrastructure/persistence/DataStore';
import { ExternalTransportClient } from '../infrastructure/integration/ExternalTransportClient';
import { Hub } from '../shared_core/entities';
import { DeviceType, Role } from '../shared_core/enums';
import { requireAuth } from '../modules/m1_account/rbacMiddleware';
import { HubMonitor } from '../modules/m2_search/SearchHubMonitor';
import { DispatchRuleEngine } from '../modules/m6_dispatch_incident/DispatchRuleEngine';
import { IncidentService } from '../modules/m6_dispatch_incident/IncidentService';
import { DispatchOrderStatus } from '../modules/m6_dispatch_incident/types';

export class DispatchController {
  public readonly router = Router();

  constructor(
    private readonly store: DataStore = DataStore.getInstance(),
    private readonly ruleEngine: DispatchRuleEngine = new DispatchRuleEngine(),
    private readonly transportClient: ExternalTransportClient = new ExternalTransportClient(),
    private readonly hubMonitor: HubMonitor = new HubMonitor(store),
  ) {
    this.router.post('/thresholds', requireAuth([Role.OPERATOR]), this.configureHubThresholds.bind(this));
    this.router.get('/plan', requireAuth([Role.OPERATOR]), this.getDispatchPlan.bind(this));
    this.router.post('/confirm', requireAuth([Role.OPERATOR]), this.confirmDispatch.bind(this));
  }

  configureHubThresholds(req: Request, res: Response): void {
    const configs: Record<string, number> = req.body.configs ?? {};
    const totalFleet = this.store.vehicles.size;

    const hubs = Object.keys(configs)
      .map((id) => this.hubMonitor.getHubDetail(id))
      .filter((h): h is Hub => Boolean(h));
    hubs.forEach((h) => h.setMinVehicleThreshold(configs[h.hubId]));

    if (!this.ruleEngine.validateTotalThresholdRule(hubs, totalFleet)) {
      res.status(400).json({
        success: false,
        message: 'Sum of minVehicleThreshold across hubs cannot exceed 70% of total fleet',
      });
      return;
    }

    for (const [hubId, minCount] of Object.entries(configs)) {
      const hub = this.store.findById<Hub>('hubs', hubId);
      if (hub) {
        hub.setMinVehicleThreshold(minCount);
        this.store.save('hubs', hubId, hub);
      }
    }
    res.json({ success: true, message: 'Thresholds updated' });
  }

  getDispatchPlan(_req: Request, res: Response): void {
    const hubs = this.store
      .findAll<Hub>('hubs')
      .map((h) => this.hubMonitor.getHubDetail(h.hubId))
      .filter((h): h is Hub => Boolean(h));
    const plan = this.ruleEngine.generateRebalancePlan(hubs);
    this.store.save('dispatchPlans', plan.planId, plan);
    res.json({ success: true, data: plan });
  }

  async confirmDispatch(req: Request, res: Response): Promise<void> {
    const plan = req.body.plan;
    if (!plan?.orders) {
      res.status(400).json({ success: false, message: 'Invalid dispatch plan' });
      return;
    }
    for (const order of plan.orders) {
      order.status = DispatchOrderStatus.CONFIRMED;
      await this.transportClient.sendDispatchOrder(order);
      this.store.save('dispatchOrders', order.orderId, order);
    }
    res.json({ success: true, message: 'Dispatch plan confirmed' });
  }
}

export class IncidentController {
  public readonly router = Router();

  constructor(private readonly incidentService: IncidentService = new IncidentService()) {
    this.router.get('/', requireAuth([Role.OPERATOR]), this.getIncidents.bind(this));
    this.router.post('/', requireAuth([Role.OPERATOR, Role.STUDENT]), this.createIncident.bind(this));
    this.router.post('/:ticketId/assign', requireAuth([Role.OPERATOR]), this.assignIncident.bind(this));
  }

  getIncidents(_req: Request, res: Response): void {
    res.json({ success: true, data: this.incidentService.getIncidents() });
  }

  createIncident(req: Request, res: Response): void {
    const { deviceId, deviceType, details } = req.body;
    const ticket = this.incidentService.createIncident(
      deviceId,
      (deviceType as DeviceType) ?? DeviceType.VEHICLE,
      details ?? 'Reported issue',
    );
    res.status(201).json({ success: true, data: ticket });
  }

  assignIncident(req: Request, res: Response): void {
    const ok = this.incidentService.assignIncident(
      String(req.params.ticketId),
      String(req.body.staffId),
    );
    res.json({ success: ok });
  }
}
