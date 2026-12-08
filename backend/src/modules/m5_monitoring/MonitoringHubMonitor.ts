import { DataStore } from '../../infrastructure/persistence/DataStore';
import { ChargingPort, Hub, ParkingSlot, SharedVehicle } from '../../shared_core/entities';
import { AlertLevel, DeviceType, PortStatus, SlotStatus, VehicleStatus } from '../../shared_core/enums';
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
  isAvailable: boolean;
  totalVehicleCount: number;
  totalSlotCount: number;
  totalPortCount: number;
  availableVehicleCount: number;
  freeSlotCount: number;
  freePortCount: number;
  usageRate: number;
  alertLevel: AlertLevel;
  location: {
    latitude: number;
    longitude: number;
  };
}

export class MonitoringHubMonitor {
  constructor(
    private readonly store: DataStore = DataStore.getInstance(),
    private readonly alertService: AlertService = new AlertService(store),
  ) {}

  receiveSensorData(snapshot: SensorSnapshot): void {
    const ts = new Date(snapshot.timestamp);
    const protectedVehicleStatuses = new Set<string>([
      VehicleStatus.RESERVED,
      VehicleStatus.IN_USE,
      VehicleStatus.MAINTENANCE,
      VehicleStatus.TRANSFERRING,
    ]);
    const protectedSlotStatuses = new Set<string>([
      SlotStatus.RESERVED,
      SlotStatus.OCCUPIED,
      SlotStatus.MAINTENANCE,
    ]);
    const protectedPortStatuses = new Set<string>([
      PortStatus.RESERVED,
      PortStatus.OCCUPIED,
      PortStatus.ACTIVE,
      PortStatus.MAINTENANCE,
    ]);

    this.store.withTransaction(() => {
      for (const dev of snapshot.devices) {
        if (dev.deviceType === DeviceType.VEHICLE) {
          const vehicle = this.store.findById<SharedVehicle>('vehicles', dev.deviceId);
          if (vehicle?.currentHub?.hubId === dev.hubId) {
            const nextStatus =
              protectedVehicleStatuses.has(vehicle.status) && dev.status === VehicleStatus.AVAILABLE
                ? vehicle.status
                : dev.status;
            vehicle.updateState(nextStatus, dev.batteryLevel ?? vehicle.batteryLevel, ts);
            this.store.save('vehicles', vehicle.vehicleId, vehicle);
          }
        } else if (dev.deviceType === DeviceType.PARKING_SLOT) {
          const slot = this.store.findById<ParkingSlot>('parkingSlots', dev.deviceId);
          if (slot?.hubId === dev.hubId) {
            if (protectedSlotStatuses.has(slot.status) && dev.status === SlotStatus.AVAILABLE) {
              continue;
            }
            slot.updateState(dev.status, ts);
            this.store.save('parkingSlots', slot.slotId, slot);
          }
        } else if (dev.deviceType === DeviceType.CHARGING_PORT) {
          const port = this.store.findById<ChargingPort>('chargingPorts', dev.deviceId);
          if (port?.hubId === dev.hubId) {
            if (protectedPortStatuses.has(port.status) && dev.status === PortStatus.AVAILABLE) {
              continue;
            }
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
    if (rate >= WARNING_THRESHOLD) return AlertLevel.ATTENTION;
    return AlertLevel.NORMAL;
  }

  getNetworkOverview(sortByLevel = true): HubOverview[] {
    const hubs = this.store.findAll<Hub>('hubs');

    const overviews: HubOverview[] = hubs.map((h) => {
      const vehicles = this.getVehicles(h.hubId);
      const slots = this.getParkingSlots(h.hubId);
      const ports = this.getChargingPorts(h.hubId);
      const availableVehicleCount = vehicles.filter((v) => v.status === VehicleStatus.AVAILABLE).length;
      const freeSlotCount = slots.filter((slot) => slot.status === SlotStatus.AVAILABLE).length;
      const freePortCount = ports.filter((port) => port.status === PortStatus.AVAILABLE).length;

      h.setCounts({
        availableVehicles: availableVehicleCount,
        freeSlots: freeSlotCount,
        freePorts: freePortCount,
        totalVehicles: vehicles.length,
      });

      const usageRate = h.getVehicleUsageRate();
      return {
        hubId: h.hubId,
        name: h.name,
        capacity: h.capacity,
        currentCount: h.currentCount,
        isAvailable: h.isAvailable,
        totalVehicleCount: vehicles.length,
        totalSlotCount: slots.length,
        totalPortCount: ports.length,
        availableVehicleCount: h.getAvailableVehicleCount(),
        freeSlotCount: h.getFreeSlotCount(),
        freePortCount: h.getFreePortCount(),
        usageRate,
        alertLevel: this.evaluateAlertLevel(usageRate),
        location: {
          latitude: h.location.latitude,
          longitude: h.location.longitude,
        },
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
    for (const ov of overviews) {
      const hub = this.store.findById<Hub>('hubs', ov.hubId);
      if (!hub) continue;
      const openAlert = this.alertService.findOpenAlert(hub);

      if (ov.alertLevel === AlertLevel.NORMAL) {
        if (openAlert) {
          this.alertService.resolveAlert(openAlert);
        }
      } else {
        this.alertService.createOrUpdateAlert(hub, ov.usageRate, ov.alertLevel);
      }
    }
    return this.alertService.getOpenAlertsSorted();
  }
}
