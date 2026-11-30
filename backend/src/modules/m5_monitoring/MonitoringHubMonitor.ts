import { DataStore } from '../../infrastructure/persistence/DataStore';
import { ChargingPort, Hub, ParkingSlot, SharedVehicle } from '../../shared_core/entities';
import { AlertLevel, DeviceType, VehicleStatus } from '../../shared_core/enums';
import { Alert, AlertService } from './AlertService';

export const WARNING_THRESHOLD = 0.70;
export const OVERLOAD_THRESHOLD = 0.90;

export interface SensorDeviceReading {
  deviceId: string;
  deviceType: DeviceType;
  hubId: string;
  status: string;
  batteryLevel?: number;
}

export interface SensorSnapshot {
  timestamp: string;
  devices: SensorDeviceReading[];
}

export interface HubOverview {
  hubId: string;
  name: string;
  capacity: number;
  currentCount: number;
  usageRate: number;
  alertLevel: AlertLevel;
}

export class MonitoringHubMonitor {
  constructor(
    private readonly store: DataStore = DataStore.getInstance(),
    private readonly alertService: AlertService = new AlertService(store),
  ) {}

  receiveSensorData(snapshot: SensorSnapshot): void {
    const ts = new Date(snapshot.timestamp);
    this.store.withTransaction(() => {
      for (const dev of snapshot.devices) {
        if (dev.deviceType === DeviceType.VEHICLE) {
          const vehicle = this.store.findById<SharedVehicle>('vehicles', dev.deviceId);
          if (vehicle) {
            vehicle.updateState(dev.status, dev.batteryLevel ?? vehicle.batteryLevel, ts);
            this.store.save('vehicles', vehicle.vehicleId, vehicle);
          }
        } else if (dev.deviceType === DeviceType.PARKING_SLOT) {
          const slot = this.store.findById<ParkingSlot>('parkingSlots', dev.deviceId);
          if (slot) {
            slot.updateState(dev.status, ts);
            this.store.save('parkingSlots', slot.slotId, slot);
          }
        } else if (dev.deviceType === DeviceType.CHARGING_PORT) {
          const port = this.store.findById<ChargingPort>('chargingPorts', dev.deviceId);
          if (port) {
            port.updateState(dev.status, ts);
            this.store.save('chargingPorts', port.portId, port);
          }
        }
      }
    });
    this.runAlertCheck();
  }

  evaluateAlertLevel(rate: number): AlertLevel {
    if (rate >= OVERLOAD_THRESHOLD) return AlertLevel.OVERLOAD;
    if (rate > WARNING_THRESHOLD) return AlertLevel.ATTENTION;
    return AlertLevel.NORMAL;
  }

  getNetworkOverview(sortByLevel = true): HubOverview[] {
    const hubs = this.store.findAll<Hub>('hubs');

    const overviews: HubOverview[] = hubs.map((h) => {
      const vehicles = this.getVehicles(h.hubId);
      const occupiedCount = vehicles.filter((v) => v.status !== VehicleStatus.AVAILABLE).length;
      const usageRate =
        vehicles.length > 0
          ? occupiedCount / vehicles.length
          : h.capacity > 0
            ? h.currentCount / h.capacity
            : 0;
      return {
        hubId: h.hubId,
        name: h.name,
        capacity: h.capacity,
        currentCount: h.currentCount,
        usageRate: Math.round(usageRate * 100) / 100,
        alertLevel: this.evaluateAlertLevel(usageRate),
      };
    });

    if (sortByLevel) {
      const rank = { [AlertLevel.OVERLOAD]: 3, [AlertLevel.ATTENTION]: 2, [AlertLevel.NORMAL]: 1 };
      overviews.sort((a, b) => rank[b.alertLevel] - rank[a.alertLevel] || b.usageRate - a.usageRate);
    }
    return overviews;
  }

  getVehicles(hubId: string): SharedVehicle[] {
    return this.store.findAll<SharedVehicle>('vehicles').filter((v) => v.currentHub?.hubId === hubId);
  }

  getParkingSlots(hubId: string): ParkingSlot[] {
    return this.store.findAll<ParkingSlot>('parkingSlots').filter((s) => s.hubId === hubId);
  }

  getChargingPorts(hubId: string): ChargingPort[] {
    return this.store.findAll<ChargingPort>('chargingPorts').filter((p) => p.hubId === hubId);
  }

  runAlertCheck(): Alert[] {
    const overviews = this.getNetworkOverview(false);
    const activeAlerts: Alert[] = [];

    for (const ov of overviews) {
      const hub = this.store.findById<Hub>('hubs', ov.hubId);
      if (!hub) continue;
      const openAlert = this.alertService.findOpenAlert(hub);

      if (ov.alertLevel === AlertLevel.NORMAL) {
        if (openAlert) {
          this.alertService.resolveAlert(openAlert);
        }
      } else {
        const alert = this.alertService.createOrUpdateAlert(hub, ov.usageRate, ov.alertLevel);
        activeAlerts.push(alert);
      }
    }
    return activeAlerts;
  }
}
