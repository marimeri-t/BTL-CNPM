import { DeviceType } from '../../shared_core/enums';

export enum DispatchOrderStatus {
  DRAFT = 'DRAFT',
  CONFIRMED = 'CONFIRMED',
  IN_TRANSIT = 'IN_TRANSIT',
  PARTIALLY_ARRIVED = 'PARTIALLY_ARRIVED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum IncidentStatus {
  NEW = 'NEW',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
}

export interface DispatchOrder {
  orderId: string;
  sourceHubId: string;
  targetHubId: string;
  vehicleIds: string[];
  status: DispatchOrderStatus;
  createdAt: string;
}

export interface DispatchPlan {
  planId: string;
  orders: DispatchOrder[];
  createdAt: string;
}

export interface IncidentTicket {
  ticketId: string;
  deviceId: string;
  deviceType: DeviceType;
  details: string;
  status: IncidentStatus;
  assignedStaffId?: string | null;
  createdAt: string;
}

export interface ChargingSession {
  sessionId: string;
  portId: string;
  vehicleId: string;
  status: string;
}

export interface TransportEvent {
  eventId: string;
  orderId: string;
  arrivedVehicleIds: string[];
  timestamp: string;
}

export interface ITransportService {
  sendDispatchOrder(order: DispatchOrder): Promise<boolean>;
  requestEmergencySupport(vehicleId: string, location: string): Promise<void>;
}
