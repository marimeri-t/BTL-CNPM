import { DataStore } from '../../infrastructure/persistence/DataStore';
import { GPSLocationService } from '../../infrastructure/integration/GPSLocationService';
import { IoTLockService } from '../../infrastructure/integration/IoTLockService';
import { ChargingPort, Hub, ParkingSlot, SharedVehicle } from '../../shared_core/entities';
import { PortStatus, SlotStatus } from '../../shared_core/enums';

export class HubParkingService {
  constructor(
    private readonly store: DataStore = DataStore.getInstance(),
    private readonly gpsService: GPSLocationService = new GPSLocationService(),
    private readonly iotLockService: IoTLockService = new IoTLockService(),
  ) {}

  async checkVehicleLocation(vehicleId: string, hubId: string): Promise<boolean> {
    const hub = this.store.findById<Hub>('hubs', hubId);
    if (!hub) return false;

    const vehicleLoc = await this.gpsService.getVehicleLocation(vehicleId);
    return this.gpsService.verifyProximity(vehicleLoc, hub.location, 0.5);
  }

  async lockVehicle(vehicleId: string, parkingSlotId: string): Promise<boolean> {
    return this.iotLockService.lockVehicle(vehicleId, parkingSlotId);
  }

  async unlockVehicle(vehicleId: string, parkingSlotId?: string): Promise<boolean> {
    return this.iotLockService.unlockVehicle(vehicleId, parkingSlotId);
  }

  checkCharging(vehicleId: string, hubId: string, chargingPortId?: string): boolean {
    if (!chargingPortId) return false;
    const vehicle = this.store.findById<SharedVehicle>('vehicles', vehicleId);
    const port = this.store.findById<ChargingPort>('chargingPorts', chargingPortId);
    return Boolean(
      vehicle &&
        this.store.findById<Hub>('hubs', hubId) &&
        port &&
        port.hubId === hubId &&
        port.status === PortStatus.AVAILABLE,
    );
  }

  findAndLockAvailableSlot(hubId: string, returnTime: Date): ParkingSlot | null {
    if (Number.isNaN(returnTime.getTime())) return null;
    return this.store.withTransaction(() => {
      const slot = this.store
        .findAll<ParkingSlot>('parkingSlots')
        .find((s) => s.hubId === hubId && s.status === SlotStatus.AVAILABLE);
      if (!slot) return null;

      slot.updateState(SlotStatus.RESERVED, new Date());
      this.store.save('parkingSlots', slot.slotId, slot);
      return slot;
    });
  }
}
