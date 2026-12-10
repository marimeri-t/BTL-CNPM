import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { DataStore } from '../infrastructure/persistence/DataStore';
import { ExternalTransportClient } from '../infrastructure/integration/ExternalTransportClient';
import { WebSocketBroadcaster } from '../infrastructure/integration/WebSocketBroadcaster';
import { Hub, ParkingSlot, SharedVehicle } from '../shared_core/entities';
import { DeviceType, Role, SlotStatus, VehicleStatus } from '../shared_core/enums';
import { requireAuth } from '../modules/m1_account/rbacMiddleware';
import { HubMonitor } from '../modules/m2_search/SearchHubMonitor';
import { DispatchRuleEngine } from '../modules/m6_dispatch_incident/DispatchRuleEngine';
import { IncidentService } from '../modules/m6_dispatch_incident/IncidentService';
import { DispatchOrder, DispatchOrderStatus } from '../modules/m6_dispatch_incident/types';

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
    this.router.get('/orders', requireAuth([Role.OPERATOR]), this.getOrders.bind(this));
    this.router.get('/vehicles', requireAuth([Role.OPERATOR]), this.listAllVehicles.bind(this));
    this.router.post('/move', requireAuth([Role.OPERATOR]), this.moveVehicleNow.bind(this));
    this.router.post('/orders/:orderId/destination', requireAuth([Role.OPERATOR]), this.updateDestination.bind(this));
    this.router.post('/orders/:orderId/arrival', requireAuth([Role.OPERATOR]), this.confirmArrival.bind(this));
    this.router.post('/orders/:orderId/complete', requireAuth([Role.OPERATOR]), this.confirmArrival.bind(this));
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

  getOrders(_req: Request, res: Response): void {
    const orders = this.store
      .findAll<DispatchOrder>('dispatchOrders')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ success: true, data: orders });
  }

  listAllVehicles(_req: Request, res: Response): void {
    const vehicles = this.store.findAll<SharedVehicle>('vehicles').map((v) => ({
      vehicleId: v.vehicleId,
      name: v.name,
      licensePlate: v.licensePlate,
      batteryLevel: v.batteryLevel,
      status: v.status,
      hubId: v.currentHub?.hubId ?? null,
      hubName: v.currentHub?.name ?? 'Đang di chuyển',
      slotId: v.currentSlot?.slotId ?? null,
    }));
    res.json({ success: true, data: vehicles });
  }

  async moveVehicleNow(req: Request, res: Response): Promise<void> {
    const { vehicleId, targetHubId } = req.body;
    const vehicle = this.store.findById<SharedVehicle>('vehicles', String(vehicleId));
    const targetHub = this.store.findById<Hub>('hubs', String(targetHubId));
    if (!vehicle || !targetHub) {
      res.status(404).json({ success: false, message: 'Không tìm thấy xe hoặc Hub đích' });
      return;
    }
    if (vehicle.currentHub?.hubId === targetHub.hubId) {
      res.status(400).json({ success: false, message: 'Xe đang ở Hub này rồi' });
      return;
    }

    const order: DispatchOrder = {
      orderId: uuidv4(),
      sourceHubId: vehicle.currentHub?.hubId ?? 'UNKNOWN',
      targetHubId: targetHub.hubId,
      vehicleIds: [vehicle.vehicleId],
      status: DispatchOrderStatus.COMPLETED,
      createdAt: new Date().toISOString(),
    };
    await this.transportClient.sendDispatchOrder(order);

    this.store.withTransaction(() => {
      if (vehicle.currentSlot) {
        const oldSlot = this.store.findById<ParkingSlot>('parkingSlots', vehicle.currentSlot.slotId);
        if (oldSlot) {
          oldSlot.updateState(SlotStatus.AVAILABLE, new Date());
          this.store.save('parkingSlots', oldSlot.slotId, oldSlot);
        }
      }
      const newSlot = this.store
        .findAll<ParkingSlot>('parkingSlots')
        .find((s) => s.hubId === targetHub.hubId && s.status === SlotStatus.AVAILABLE);
      if (newSlot) {
        newSlot.updateState(SlotStatus.OCCUPIED, new Date());
        this.store.save('parkingSlots', newSlot.slotId, newSlot);
      }

      vehicle.updateLocation(targetHub);
      vehicle.currentSlot = newSlot ?? null;
      if (vehicle.status === VehicleStatus.TRANSFERRING) {
        vehicle.updateStatus(VehicleStatus.AVAILABLE);
      }
      this.store.save('vehicles', vehicle.vehicleId, vehicle);
      this.store.save('dispatchOrders', order.orderId, order);
    });

    WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', {
      type: 'VEHICLE_MOVED',
      vehicleId: vehicle.vehicleId,
      targetHubId: targetHub.hubId,
    });
    res.json({
      success: true,
      message: `Đã điều chuyển ${vehicle.vehicleId} sang ${targetHub.name}`,
      data: order,
    });
  }

  updateDestination(req: Request, res: Response): void {
    const order = this.store.findById<DispatchOrder>('dispatchOrders', String(req.params.orderId));
    if (!order) {
      res.status(404).json({ success: false, message: 'Dispatch order not found' });
      return;
    }
    order.targetHubId = String(req.body.newHubId);
    this.store.save('dispatchOrders', order.orderId, order);
    res.json({ success: true, data: order });
  }

  confirmArrival(req: Request, res: Response): void {
    const order = this.store.findById<DispatchOrder>('dispatchOrders', String(req.params.orderId));
    if (!order) {
      res.status(404).json({ success: false, message: 'Dispatch order not found' });
      return;
    }
    const targetHub = this.store.findById<Hub>('hubs', order.targetHubId);
    const arrivedIds: string[] = req.body.arrivedVehicleIds ?? order.vehicleIds;

    if (targetHub) {
      for (const vid of arrivedIds) {
        const vehicle = this.store.findById<SharedVehicle>('vehicles', vid);
        if (vehicle) {
          vehicle.updateLocation(targetHub);
          vehicle.updateStatus(VehicleStatus.AVAILABLE);
          this.store.save('vehicles', vid, vehicle);
        }
      }
    }
    order.status = DispatchOrderStatus.COMPLETED;
    this.store.save('dispatchOrders', order.orderId, order);
    res.json({ success: true, data: order });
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
    WebSocketBroadcaster.broadcast('RESOURCE_UPDATED', { type: 'INCIDENT_CREATED', deviceId });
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
