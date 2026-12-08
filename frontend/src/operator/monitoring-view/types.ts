export type AlertLevel = 'NORMAL' | 'ATTENTION' | 'OVERLOAD';
export type MonitoringTab = 'vehicles' | 'slots' | 'ports';

export interface HubOverviewItem {
  hubId: string;
  name: string;
  capacity: number;
  currentCount: number;
  usageRate: number;
  alertLevel: AlertLevel;
  isAvailable: boolean;
  totalVehicleCount: number;
  totalSlotCount: number;
  totalPortCount: number;
  availableVehicleCount?: number;
  freeSlotCount?: number;
  freePortCount?: number;
  location?: {
    latitude: number;
    longitude: number;
  };
}

export interface VehicleItem {
  vehicleId: string;
  name: string;
  batteryLevel: number;
  status: string;
  lastUpdated: string;
  currentHub?: { name: string; hubId: string } | null;
  currentSlot?: { slotId: string } | null;
}

export interface ParkingSlotItem {
  slotId: string;
  hubId: string;
  status: string;
  lastUpdated: string;
}

export interface ChargingPortItem {
  portId: string;
  portNumber: string;
  hubId: string;
  portType: string;
  powerOutput: number;
  status: string;
  lastUpdated: string;
}

export interface HubDetails {
  vehicles: VehicleItem[];
  slots: ParkingSlotItem[];
  ports: ChargingPortItem[];
}

export interface MonitoringAlert {
  alertId: string;
  hubId: string;
  usageRate: number;
  level: AlertLevel;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  createdAt: string;
  resolvedAt?: string | null;
}
