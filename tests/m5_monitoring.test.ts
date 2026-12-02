import { afterEach, describe, it, expect, beforeEach, vi } from 'vitest';
import { DataStore } from '../backend/src/infrastructure/persistence/DataStore';
import { SeedData } from '../backend/src/infrastructure/persistence/SeedData';
import { createApp } from '../backend/src/app';
import { MonitoringHubMonitor } from '../backend/src/modules/m5_monitoring/MonitoringHubMonitor';
import { AlertService } from '../backend/src/modules/m5_monitoring/AlertService';
import { WebSocketBroadcaster } from '../backend/src/infrastructure/integration/WebSocketBroadcaster';
import { Hub, Location, SharedVehicle } from '../backend/src/shared_core/entities';
import { AlertLevel, DeviceType, PortStatus, SlotStatus, VehicleStatus } from '../backend/src/shared_core/enums';

function addUsageHub(store: DataStore, hubId: string, totalVehicles: number, usedVehicles: number): SharedVehicle[] {
  const hub = new Hub(hubId, hubId, totalVehicles, usedVehicles, 0, true, new Location(10, 106));
  store.hubs.set(hubId, hub);

  const vehicles = Array.from({ length: totalVehicles }, (_, index) => {
    const vehicleId = `${hubId}_VEH_${index + 1}`;
    const status = index < usedVehicles ? VehicleStatus.RESERVED : VehicleStatus.AVAILABLE;
    const vehicle = new SharedVehicle(vehicleId, vehicleId, `${hubId}-${index + 1}`, 80, status, hub);
    store.vehicles.set(vehicleId, vehicle);
    return vehicle;
  });
  return vehicles;
}

function setUsedVehicleCount(vehicles: SharedVehicle[], usedVehicles: number): void {
  vehicles.forEach((vehicle, index) => {
    vehicle.updateStatus(index < usedVehicles ? VehicleStatus.RESERVED : VehicleStatus.AVAILABLE);
  });
}

describe('Module 5: Network Monitoring & Overload Alerts (TC01-TC11)', () => {
  let store: DataStore;

  beforeEach(() => {
    store = new DataStore();
    SeedData.seed(store);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('TC-M5-01: Evaluates NORMAL, ATTENTION (>=0.70), and OVERLOAD (>=0.90) thresholds', () => {
    const monitor = new MonitoringHubMonitor(store, new AlertService(store));
    expect(monitor.evaluateAlertLevel(0.69)).toBe(AlertLevel.NORMAL);
    expect(monitor.evaluateAlertLevel(0.70)).toBe(AlertLevel.ATTENTION);
    expect(monitor.evaluateAlertLevel(0.75)).toBe(AlertLevel.ATTENTION);
    expect(monitor.evaluateAlertLevel(0.90)).toBe(AlertLevel.OVERLOAD);
  });

  it('TC01: lists all hubs with available vehicle, parking, and charging counts', () => {
    const monitor = new MonitoringHubMonitor(store, new AlertService(store));
    const hubs = monitor.getNetworkOverview(false);
    const hub = hubs.find((item) => item.hubId === 'HUB_KTX_A');

    expect(hubs).toHaveLength(4);
    expect(hub).toMatchObject({
      availableVehicleCount: 2,
      totalVehicleCount: 2,
      freeSlotCount: 4,
      totalSlotCount: 4,
      freePortCount: 2,
      totalPortCount: 2,
      isAvailable: true,
      usageRate: 0,
    });
  });

  it('TC02: sorts overload, attention, and normal hubs, then sorts equal levels by usage', () => {
    const testStore = new DataStore();
    addUsageHub(testStore, 'NORMAL_50', 10, 5);
    addUsageHub(testStore, 'ATTENTION_80', 10, 8);
    addUsageHub(testStore, 'OVERLOAD_90', 10, 9);
    addUsageHub(testStore, 'OVERLOAD_100', 10, 10);
    const monitor = new MonitoringHubMonitor(testStore, new AlertService(testStore));

    expect(monitor.getNetworkOverview(true).map((hub) => hub.hubId)).toEqual([
      'OVERLOAD_100',
      'OVERLOAD_90',
      'ATTENTION_80',
      'NORMAL_50',
    ]);
  });

  it('TC03: returns an error on a transient overview query failure and succeeds on retry', () => {
    const monitor = new MonitoringHubMonitor(store, new AlertService(store));
    const findAll = vi.spyOn(store, 'findAll');
    findAll.mockImplementationOnce(() => {
      throw new Error('Simulated query timeout');
    });

    expect(() => monitor.getNetworkOverview()).toThrow('Simulated query timeout');
    findAll.mockRestore();
    expect(monitor.getNetworkOverview()).toHaveLength(4);
  });

  it('creates an open alert for a high-usage seeded hub when the app starts', () => {
    const sharedStore = DataStore.getInstance();
    sharedStore.clear();

    try {
      createApp();

      const alerts = new AlertService(sharedStore).getOpenAlertsSorted();
      expect(alerts).toEqual(expect.arrayContaining([expect.objectContaining({
        hubId: 'HUB_KTX_B',
        usageRate: expect.closeTo(8 / 9),
        level: AlertLevel.ATTENTION,
        status: 'OPEN',
      })]));
    } finally {
      sharedStore.clear();
    }
  });

  it('ignores sensor readings whose hubId does not match the identified device', () => {
    const monitor = new MonitoringHubMonitor(store, new AlertService(store));
    const vehicle = store.findById<SharedVehicle>('vehicles', 'VEH_001');
    expect(vehicle?.status).toBe(VehicleStatus.AVAILABLE);

    monitor.receiveSensorData({
      timestamp: new Date().toISOString(),
      devices: [{
        deviceId: 'VEH_001',
        deviceType: DeviceType.VEHICLE,
        hubId: 'HUB_KTX_B',
        status: VehicleStatus.RESERVED,
      }],
    });
    expect(vehicle?.status).toBe(VehicleStatus.AVAILABLE);
  });

  it('TC05: provides hub identity, location, resource counts, and detail lists', () => {
    const monitor = new MonitoringHubMonitor(store, new AlertService(store));
    const hub = monitor.getNetworkOverview(false).find((item) => item.hubId === 'HUB_KTX_A');

    expect(hub).toMatchObject({
      name: 'Hub KTX Khu A',
      location: { latitude: 10.8785, longitude: 106.8062 },
      availableVehicleCount: 2,
      freeSlotCount: 4,
      freePortCount: 2,
    });
    expect(monitor.getVehicles('HUB_KTX_A')).toHaveLength(2);
    expect(monitor.getParkingSlots('HUB_KTX_A')).toHaveLength(4);
    expect(monitor.getChargingPorts('HUB_KTX_A')).toHaveLength(2);
  });

  it('TC06: returns vehicle, parking-slot, and charging-port status details', () => {
    const monitor = new MonitoringHubMonitor(store, new AlertService(store));
    const vehicle = monitor.getVehicles('HUB_KTX_B').find((item) => item.vehicleId === 'VEH_003');
    const movingVehicle = monitor.getVehicles('HUB_KTX_B').find((item) => item.vehicleId === 'VEH_006_T');
    const occupiedSlot = monitor.getParkingSlots('HUB_KTX_B').find((item) => item.slotId === 'HUB_KTX_B_SLOT_7');
    const occupiedPort = monitor.getChargingPorts('HUB_KTX_B').find((item) => item.portId === 'PORT_B3');

    expect(vehicle).toMatchObject({
      name: 'VinFast Klara S #3',
      licensePlate: '59-MD1-003',
      batteryLevel: 15,
      status: VehicleStatus.NEEDS_CHARGING,
      currentSlot: { slotId: 'HUB_KTX_B_SLOT_1' },
    });
    expect(movingVehicle?.status).toBe(VehicleStatus.MOVING);
    expect(occupiedSlot).toMatchObject({ status: SlotStatus.OCCUPIED });
    expect(occupiedPort).toMatchObject({
      portType: 'FAST_DC',
      status: PortStatus.OCCUPIED,
    });
  });

  it('TC07: records the disconnected vehicle status and telemetry timestamp', () => {
    const monitor = new MonitoringHubMonitor(store, new AlertService(store));
    const vehicle = store.findById<SharedVehicle>('vehicles', 'VEH_001');
    const timestamp = '2026-12-03T00:00:00.000Z';

    monitor.receiveSensorData({
      timestamp,
      devices: [{
        deviceId: 'VEH_001',
        deviceType: DeviceType.VEHICLE,
        hubId: 'HUB_KTX_A',
        status: VehicleStatus.OFFLINE,
      }],
    });

    expect(vehicle?.status).toBe(VehicleStatus.OFFLINE);
    expect(vehicle?.lastUpdated.toISOString()).toBe(timestamp);
  });

  it('TC08: does not create an alert at 50% usage', () => {
    const testStore = new DataStore();
    addUsageHub(testStore, 'TEST_HUB', 10, 5);
    const service = new AlertService(testStore);
    const monitor = new MonitoringHubMonitor(testStore, service);

    expect(monitor.runAlertCheck()).toEqual([]);
    expect(service.getOpenAlertsSorted()).toHaveLength(0);
    expect(monitor.getNetworkOverview(false)[0].alertLevel).toBe(AlertLevel.NORMAL);
  });

  it('TC09: creates one attention alert at 80% usage', () => {
    const testStore = new DataStore();
    addUsageHub(testStore, 'TEST_HUB', 10, 8);
    const service = new AlertService(testStore);
    const monitor = new MonitoringHubMonitor(testStore, service);
    const alerts = monitor.runAlertCheck();

    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      hubId: 'TEST_HUB',
      usageRate: 0.8,
      level: AlertLevel.ATTENTION,
      status: 'OPEN',
    });
  });

  it('TC10: creates an overload alert and broadcasts the popup event at 90% usage', () => {
    const testStore = new DataStore();
    addUsageHub(testStore, 'TEST_HUB', 10, 9);
    const service = new AlertService(testStore);
    const monitor = new MonitoringHubMonitor(testStore, service);
    const broadcast = vi.spyOn(WebSocketBroadcaster, 'broadcast');

    const alerts = monitor.runAlertCheck();

    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      hubId: 'TEST_HUB',
      usageRate: 0.9,
      level: AlertLevel.OVERLOAD,
      status: 'OPEN',
    });
    expect(broadcast).toHaveBeenCalledWith('OPERATOR_OVERLOAD_POPUP', expect.objectContaining({
      alertId: alerts[0].alertId,
    }));
  });

  it('TC11: updates one open alert, escalates it, and resolves it below threshold', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T00:00:00.000Z'));
    const testStore = new DataStore();
    const vehicles = addUsageHub(testStore, 'TEST_HUB', 10, 8);
    const service = new AlertService(testStore);
    const monitor = new MonitoringHubMonitor(testStore, service);

    const first = monitor.runAlertCheck()[0];
    const firstDetectedAt = first.lastDetectedAt;
    vi.advanceTimersByTime(60_000);
    const refreshed = monitor.runAlertCheck()[0];

    expect(refreshed.alertId).toBe(first.alertId);
    expect(refreshed.lastDetectedAt).not.toBe(firstDetectedAt);
    expect(service.getOpenAlertsSorted()).toHaveLength(1);

    setUsedVehicleCount(vehicles, 9);
    const escalated = monitor.runAlertCheck()[0];
    expect(escalated.alertId).toBe(first.alertId);
    expect(escalated.level).toBe(AlertLevel.OVERLOAD);

    setUsedVehicleCount(vehicles, 6);
    expect(monitor.runAlertCheck()).toEqual([]);
    expect(service.findAlertById(first.alertId)?.status).toBe('RESOLVED');
  });

  it('refreshes an open alert without notifying operators again, then resolves it', () => {
    const service = new AlertService(store);
    const hub = store.findById<Hub>('hubs', 'HUB_KTX_A');
    if (!hub) throw new Error('Seed hub not found');
    const notify = vi.spyOn(WebSocketBroadcaster, 'broadcast');

    const first = service.createOrUpdateAlert(hub, 0.70, AlertLevel.ATTENTION);
    const refreshed = service.createOrUpdateAlert(hub, 0.90, AlertLevel.OVERLOAD);

    expect(refreshed.alertId).toBe(first.alertId);
    expect(refreshed.usageRate).toBe(0.90);
    expect(refreshed.level).toBe(AlertLevel.OVERLOAD);
    expect(refreshed.lastDetectedAt).toBeTruthy();
    expect(notify).toHaveBeenCalledTimes(1);
    expect(service.getOpenAlertsSorted()).toHaveLength(1);

    service.resolveAlert(refreshed);
    expect(service.getOpenAlertsSorted()).toHaveLength(0);
  });
});
