import { DataStore } from '../../infrastructure/persistence/DataStore';
import { ChargingPort, Hub, ParkingSlot, SharedVehicle } from '../../shared_core/entities';
import { PortStatus, SlotStatus } from '../../shared_core/enums';

export class HubMonitor {
  constructor(private readonly store: DataStore = DataStore.getInstance()) {}

  getHubDetail(id: string): Hub | null {
    const hub = this.store.findById<Hub>('hubs', id);
    if (!hub) return null;

    const allVehiclesAtHub = this.store
      .findAll<SharedVehicle>('vehicles')
      .filter((v) => v.currentHub?.hubId === id);
    const rentableVehicles = this.listVehicles(id);
    const slots = this.listSlots(id);
    const ports = this.listPorts(id);

    hub.setCounts({
      availableVehicles: rentableVehicles.length,
      freeSlots: slots.filter((s) => s.status === SlotStatus.AVAILABLE).length,
      freePorts: ports.filter((p) => p.status === PortStatus.AVAILABLE).length,
      totalVehicles: allVehiclesAtHub.length,
    });
    return hub;
  }

  listVehicles(id: string): SharedVehicle[] {
    return this.store
      .findAll<SharedVehicle>('vehicles')
      .filter((v) => v.currentHub?.hubId === id && v.isRentable(20));
  }

  listSlots(id: string): ParkingSlot[] {
    return this.store.findAll<ParkingSlot>('parkingSlots').filter((s) => s.hubId === id);
  }

  listPorts(id: string): ChargingPort[] {
    return this.store.findAll<ChargingPort>('chargingPorts').filter((p) => p.hubId === id);
  }

  isDataFresh(hub: Hub, maxAgeMs = 60_000): boolean {
    return Date.now() - hub.lastUpdated.getTime() <= maxAgeMs;
  }
}
