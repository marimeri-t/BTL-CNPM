import {
  ChargingPort,
  ChargingSchedule,
  Hub,
  ParkingSlot,
  ParkingTicket,
  Reservation,
  SharedVehicle,
  Trip,
  User,
  UserSession,
} from '../../shared_core/entities';
import { Role, UserStatus } from '../../shared_core/enums';
import { Alert } from '../../modules/m5_monitoring/AlertService';
import {
  ChargingSession,
  DispatchOrder,
  DispatchPlan,
  IncidentTicket,
} from '../../modules/m6_dispatch_incident/types';
import { ScenarioParameters, SimulationResultDTO } from '../../modules/m8_simulation/types';

export interface StoredUserRecord {
  user: User;
  passwordHash: string;
  role: Role;
  status: UserStatus;
}

export interface StoredReservationRecord {
  reservation: Reservation;
  pickupCode: string;
}

export interface StoredParkingTicketRecord {
  ticket: ParkingTicket;
  status: 'CONFIRMED' | 'CANCELLED' | 'EXPIRED';
}

export interface StoredChargingScheduleRecord {
  schedule: ChargingSchedule;
  notifyStatus: string;
}

export interface NotificationLog {
  logId: string;
  sessionId: string;
  recipientId: string;
  channel: string;
  message: string;
  status: string;
  retryCount: number;
  createdAt: string;
}

export interface SmsRetryTask {
  taskId: string;
  sessionId: string;
  userId: string;
  phoneNumber: string;
  title: string;
  body: string;
  portId?: string;
  attempts: number;
}

export interface SavedSimulationScenario {
  scenarioId: string;
  parameters: ScenarioParameters;
  result: SimulationResultDTO;
  createdAt: string;
}

export type CollectionKey =
  | 'users'
  | 'sessions'
  | 'hubs'
  | 'vehicles'
  | 'parkingSlots'
  | 'chargingPorts'
  | 'reservations'
  | 'trips'
  | 'parkingTickets'
  | 'chargingSchedules'
  | 'alerts'
  | 'incidentTickets'
  | 'dispatchPlans'
  | 'dispatchOrders'
  | 'chargingSessions'
  | 'notificationLogs'
  | 'smsRetryTasks'
  | 'scenarioParameters';

export class DataStore {
  private static instance: DataStore;

  public simulateConnectionError = false;
  private readonly locks = new Set<string>();

  public users = new Map<string, StoredUserRecord>();
  public sessions = new Map<string, UserSession>();
  public hubs = new Map<string, Hub>();
  public vehicles = new Map<string, SharedVehicle>();
  public parkingSlots = new Map<string, ParkingSlot>();
  public chargingPorts = new Map<string, ChargingPort>();
  public reservations = new Map<string, StoredReservationRecord>();
  public trips = new Map<string, Trip>();
  public parkingTickets = new Map<string, StoredParkingTicketRecord>();
  public chargingSchedules = new Map<string, StoredChargingScheduleRecord>();
  public alerts = new Map<string, Alert>();
  public incidentTickets = new Map<string, IncidentTicket>();
  public dispatchPlans = new Map<string, DispatchPlan>();
  public dispatchOrders = new Map<string, DispatchOrder>();
  public chargingSessions = new Map<string, ChargingSession>();
  public notificationLogs = new Map<string, NotificationLog>();
  public smsRetryTasks = new Map<string, SmsRetryTask>();
  public scenarioParameters = new Map<string, SavedSimulationScenario>();

  static getInstance(): DataStore {
    if (!DataStore.instance) {
      DataStore.instance = new DataStore();
    }
    return DataStore.instance;
  }

  setSimulateConnectionError(enabled: boolean): void {
    this.simulateConnectionError = enabled;
  }

  private assertConnection(): void {
    if (this.simulateConnectionError) {
      throw new Error('Simulated DataStore connection error');
    }
  }

  private getMap<T>(collection: CollectionKey): Map<string, T> {
    return this[collection] as unknown as Map<string, T>;
  }

  findById<T>(collection: CollectionKey, id: string): T | undefined {
    return this.getMap<T>(collection).get(id);
  }

  findAll<T>(collection: CollectionKey): T[] {
    return Array.from(this.getMap<T>(collection).values());
  }

  save<T>(collection: CollectionKey, id: string, entity: T): T {
    this.assertConnection();
    this.getMap<T>(collection).set(id, entity);
    return entity;
  }

  update<T>(collection: CollectionKey, id: string, entity: T): T {
    this.assertConnection();
    const map = this.getMap<T>(collection);
    if (!map.has(id)) {
      throw new Error(`Entity ${id} not found in ${collection}`);
    }
    map.set(id, entity);
    return entity;
  }

  delete(collection: CollectionKey, id: string): boolean {
    this.assertConnection();
    return this.getMap(collection).delete(id);
  }

  clear(): void {
    this.users.clear();
    this.sessions.clear();
    this.hubs.clear();
    this.vehicles.clear();
    this.parkingSlots.clear();
    this.chargingPorts.clear();
    this.reservations.clear();
    this.trips.clear();
    this.parkingTickets.clear();
    this.chargingSchedules.clear();
    this.alerts.clear();
    this.incidentTickets.clear();
    this.dispatchPlans.clear();
    this.dispatchOrders.clear();
    this.chargingSessions.clear();
    this.notificationLogs.clear();
    this.smsRetryTasks.clear();
    this.scenarioParameters.clear();
    this.locks.clear();
  }

  /**
   * Synchronous mutex + rollback transaction for In-Memory concurrency & error-simulation safety.
   */
  withTransaction<T>(fn: () => T, resourceKey?: string): T {
    this.assertConnection();
    if (resourceKey) {
      if (this.locks.has(resourceKey)) {
        throw new Error(`Resource ${resourceKey} is currently locked`);
      }
      this.locks.add(resourceKey);
    }

    const snapshot = this.takeSnapshot();
    try {
      const result = fn();
      this.assertConnection();
      return result;
    } catch (err) {
      this.restoreSnapshot(snapshot);
      throw err;
    } finally {
      if (resourceKey) {
        this.locks.delete(resourceKey);
      }
    }
  }

  private takeSnapshot() {
    return {
      users: new Map(this.users),
      sessions: new Map(this.sessions),
      hubs: new Map(this.hubs),
      vehicles: new Map(this.vehicles),
      parkingSlots: new Map(this.parkingSlots),
      chargingPorts: new Map(this.chargingPorts),
      reservations: new Map(this.reservations),
      trips: new Map(this.trips),
      parkingTickets: new Map(this.parkingTickets),
      chargingSchedules: new Map(this.chargingSchedules),
      alerts: new Map(this.alerts),
      incidentTickets: new Map(this.incidentTickets),
      dispatchPlans: new Map(this.dispatchPlans),
      dispatchOrders: new Map(this.dispatchOrders),
      chargingSessions: new Map(this.chargingSessions),
      notificationLogs: new Map(this.notificationLogs),
      smsRetryTasks: new Map(this.smsRetryTasks),
      scenarioParameters: new Map(this.scenarioParameters),
    };
  }

  private restoreSnapshot(snap: ReturnType<DataStore['takeSnapshot']>): void {
    this.users = snap.users;
    this.sessions = snap.sessions;
    this.hubs = snap.hubs;
    this.vehicles = snap.vehicles;
    this.parkingSlots = snap.parkingSlots;
    this.chargingPorts = snap.chargingPorts;
    this.reservations = snap.reservations;
    this.trips = snap.trips;
    this.parkingTickets = snap.parkingTickets;
    this.chargingSchedules = snap.chargingSchedules;
    this.alerts = snap.alerts;
    this.incidentTickets = snap.incidentTickets;
    this.dispatchPlans = snap.dispatchPlans;
    this.dispatchOrders = snap.dispatchOrders;
    this.chargingSessions = snap.chargingSessions;
    this.notificationLogs = snap.notificationLogs;
    this.smsRetryTasks = snap.smsRetryTasks;
    this.scenarioParameters = snap.scenarioParameters;
  }
}
