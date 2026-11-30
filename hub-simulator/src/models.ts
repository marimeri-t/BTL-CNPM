export enum DeviceType {
  PARKING_SLOT = 'PARKING_SLOT',
  CHARGING_PORT = 'CHARGING_PORT',
  VEHICLE = 'VEHICLE',
}

export interface Device {
  deviceId: string;
  deviceType: DeviceType;
  hubId: string;
  status: string;
  batteryLevel?: number;
  locked?: boolean;
}

export interface SensorSnapshot {
  timestamp: string;
  devices: Device[];
}
