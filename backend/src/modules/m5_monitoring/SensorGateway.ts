import { DeviceType, PortStatus, SlotStatus, VehicleStatus } from '../../shared_core/enums';
import { MonitoringHubMonitor, SensorSnapshot } from './MonitoringHubMonitor';

export class SensorGateway {
  constructor(private readonly hubMonitor: MonitoringHubMonitor = new MonitoringHubMonitor()) {}

  onData(snapshot: SensorSnapshot): void {
    
    // Validate snapshot before sending
    const valid = snapshot
      && typeof snapshot.timestamp === 'string'
      && Number.isFinite(Date.parse(snapshot.timestamp))
      && Array.isArray(snapshot.devices)
      && snapshot.devices.every((device) => {
        if (
          !device
          || typeof device.deviceId !== 'string'
          || !device.deviceId.trim()
          || typeof device.hubId !== 'string'
          || !device.hubId.trim()
          || !Object.values(DeviceType).includes(device.deviceType)
        ) {
          return false;
        }

        const statuses = device.deviceType === DeviceType.VEHICLE
          ? Object.values(VehicleStatus)
          : device.deviceType === DeviceType.PARKING_SLOT
            ? Object.values(SlotStatus)
            : Object.values(PortStatus);
        return statuses.some((status) => status === device.status)
          && (device.deviceType !== DeviceType.VEHICLE
            || device.batteryLevel === undefined
            || (Number.isFinite(device.batteryLevel) && device.batteryLevel >= 0 && device.batteryLevel <= 100));
      });

    if (!valid) {
      console.warn('[SensorGateway] Ignored invalid sensor snapshot.');
      return;
    }

    this.hubMonitor.receiveSensorData(snapshot);
  }
}
