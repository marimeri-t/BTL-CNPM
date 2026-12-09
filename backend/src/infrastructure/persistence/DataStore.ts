import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  ChargingPort,
  ChargingSchedule,
  Hub,
  Location,
  Operator,
  ParkingSlot,
  ParkingTicket,
  Reservation,
  SharedVehicle,
  Student,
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
  status: 'CONFIRMED' | 'CANCELLED' | 'EXPIRED' | 'COMPLETED';
  pinCode?: string;
  checkedInAt?: string | null;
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

const persistedClasses = new Map<string, { prototype: object }>([
  ['ChargingPort', ChargingPort],
  ['ChargingSchedule', ChargingSchedule],
  ['Hub', Hub],
  ['Location', Location],
  ['Operator', Operator],
  ['ParkingSlot', ParkingSlot],
  ['ParkingTicket', ParkingTicket],
  ['Reservation', Reservation],
  ['SharedVehicle', SharedVehicle],
  ['Student', Student],
  ['Trip', Trip],
  ['UserSession', UserSession],
]);

const typeMarker = '__dataStoreType';

function encodeValue(value: unknown, seen = new WeakSet<object>()): unknown {
  if (value instanceof Date) {
    return { [typeMarker]: 'Date', value: value.toISOString() };
  }
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) {
    throw new Error('Cannot persist circular DataStore values');
  }
  seen.add(value);

  if (Array.isArray(value)) {
    const encoded = value.map((item) => encodeValue(item, seen));
    seen.delete(value);
    return encoded;
  }

  const result: Record<string, unknown> = {};
  const className = Object.getPrototypeOf(value)?.constructor?.name;
  if (className && className !== 'Object') {
    if (!persistedClasses.has(className)) {
      throw new Error(`Unsupported DataStore class: ${className}`);
    }
    result[typeMarker] = className;
  }
  for (const [key, entry] of Object.entries(value)) {
    result[key] = encodeValue(entry, seen);
  }
  seen.delete(value);
  return result;
}

function decodeValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decodeValue);
  if (value === null || typeof value !== 'object') return value;

  const record = value as Record<string, unknown>;
  if (record[typeMarker] === 'Date') {
    if (typeof record.value !== 'string') {
      throw new Error('Invalid persisted Date value');
    }
    return new Date(record.value);
  }

  const decoded: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(record)) {
    if (key !== typeMarker) decoded[key] = decodeValue(entry);
  }

  const className = record[typeMarker];
  if (className !== undefined) {
    if (typeof className !== 'string') {
      throw new Error('Invalid persisted DataStore class marker');
    }
    const constructor = persistedClasses.get(className);
    if (!constructor) throw new Error(`Unknown persisted DataStore class: ${className}`);
    Object.setPrototypeOf(decoded, constructor.prototype);
  }
  return decoded;
}

function cloneValue<T>(value: T): T {
  return decodeValue(encodeValue(value)) as T;
}

export class DataStore {
  private static instance: DataStore;

  private readonly database: DatabaseSync;
  private transactionDepth = 0;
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

  constructor(databasePath = DataStore.defaultDatabasePath()) {
    if (databasePath !== ':memory:') {
      const resolvedPath = resolve(databasePath);
      mkdirSync(dirname(resolvedPath), { recursive: true });
      databasePath = resolvedPath;
    }

    this.database = new DatabaseSync(databasePath, { timeout: 5000 });
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS datastore_entries (
        collection TEXT NOT NULL,
        entry_id TEXT NOT NULL,
        payload TEXT NOT NULL,
        PRIMARY KEY (collection, entry_id)
      )
    `);
    this.loadPersistedEntries();
  }

  private static defaultDatabasePath(): string {
    if (process.env.NODE_ENV === 'test') return ':memory:';
    return process.env.DATASTORE_DB_PATH || resolve(process.cwd(), 'data', 'smart-e-mobility.sqlite');
  }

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

  private loadPersistedEntries(): void {
    const rows = this.database
      .prepare('SELECT collection, entry_id, payload FROM datastore_entries')
      .all() as Array<{ collection: string; entry_id: string; payload: string }>;

    for (const row of rows) {
      if (!this.isCollectionKey(row.collection)) {
        throw new Error(`Unknown persisted DataStore collection: ${row.collection}`);
      }
      const entity = decodeValue(JSON.parse(row.payload));
      this.getMap<unknown>(row.collection).set(row.entry_id, entity);
    }
    this.restoreVehicleReferences();
  }

  private isCollectionKey(value: string): value is CollectionKey {
    return [
      'users',
      'sessions',
      'hubs',
      'vehicles',
      'parkingSlots',
      'chargingPorts',
      'reservations',
      'trips',
      'parkingTickets',
      'chargingSchedules',
      'alerts',
      'incidentTickets',
      'dispatchPlans',
      'dispatchOrders',
      'chargingSessions',
      'notificationLogs',
      'smsRetryTasks',
      'scenarioParameters',
    ].includes(value);
  }

  private restoreVehicleReferences(): void {
    for (const vehicle of this.vehicles.values()) {
      if (vehicle.currentHub) {
        vehicle.currentHub = this.hubs.get(vehicle.currentHub.hubId) ?? vehicle.currentHub;
      }
      if (vehicle.currentSlot) {
        vehicle.currentSlot = this.parkingSlots.get(vehicle.currentSlot.slotId) ?? vehicle.currentSlot;
      }
    }
  }

  private persistEntry<T>(collection: CollectionKey, id: string, entity: T): void {
    const payload = JSON.stringify(encodeValue(entity));
    this.database
      .prepare(
        `INSERT INTO datastore_entries (collection, entry_id, payload)
         VALUES (?, ?, ?)
         ON CONFLICT(collection, entry_id) DO UPDATE SET payload = excluded.payload`,
      )
      .run(collection, id, payload);
  }

  findById<T>(collection: CollectionKey, id: string): T | undefined {
    return this.getMap<T>(collection).get(id);
  }

  findAll<T>(collection: CollectionKey): T[] {
    return Array.from(this.getMap<T>(collection).values());
  }

  save<T>(collection: CollectionKey, id: string, entity: T): T {
    this.assertConnection();
    this.persistEntry(collection, id, entity);
    this.getMap<T>(collection).set(id, entity);
    return entity;
  }

  update<T>(collection: CollectionKey, id: string, entity: T): T {
    this.assertConnection();
    const map = this.getMap<T>(collection);
    if (!map.has(id)) {
      throw new Error(`Entity ${id} not found in ${collection}`);
    }
    this.persistEntry(collection, id, entity);
    map.set(id, entity);
    return entity;
  }

  delete(collection: CollectionKey, id: string): boolean {
    this.assertConnection();
    this.database
      .prepare('DELETE FROM datastore_entries WHERE collection = ? AND entry_id = ?')
      .run(collection, id);
    return this.getMap(collection).delete(id);
  }

  persistAll(): void {
    this.assertConnection();
    this.withTransaction(() => {
      for (const collection of this.collectionKeys()) {
        for (const [id, entity] of this.getMap(collection)) {
          this.persistEntry(collection, id, entity);
        }
      }
    });
  }

  clear(): void {
    this.database.exec('DELETE FROM datastore_entries');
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

  withTransaction<T>(fn: () => T, resourceKey?: string): T {
    this.assertConnection();
    if (resourceKey) {
      if (this.locks.has(resourceKey)) {
        throw new Error(`Resource ${resourceKey} is currently locked`);
      }
      this.locks.add(resourceKey);
    }

    const snapshot = this.takeSnapshot();
    const savepoint = `datastore_transaction_${this.transactionDepth}`;
    try {
      this.database.exec(
        this.transactionDepth === 0 ? 'BEGIN IMMEDIATE' : `SAVEPOINT ${savepoint}`,
      );
      this.transactionDepth++;
      const result = fn();
      this.assertConnection();
      this.transactionDepth--;
      this.database.exec(
        this.transactionDepth === 0 ? 'COMMIT' : `RELEASE SAVEPOINT ${savepoint}`,
      );
      return result;
    } catch (err) {
      if (this.transactionDepth > 0) {
        this.transactionDepth--;
        this.database.exec(
          this.transactionDepth === 0
            ? 'ROLLBACK'
            : `ROLLBACK TO SAVEPOINT ${savepoint}; RELEASE SAVEPOINT ${savepoint}`,
        );
      }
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
      users: this.cloneMap(this.users),
      sessions: this.cloneMap(this.sessions),
      hubs: this.cloneMap(this.hubs),
      vehicles: this.cloneMap(this.vehicles),
      parkingSlots: this.cloneMap(this.parkingSlots),
      chargingPorts: this.cloneMap(this.chargingPorts),
      reservations: this.cloneMap(this.reservations),
      trips: this.cloneMap(this.trips),
      parkingTickets: this.cloneMap(this.parkingTickets),
      chargingSchedules: this.cloneMap(this.chargingSchedules),
      alerts: this.cloneMap(this.alerts),
      incidentTickets: this.cloneMap(this.incidentTickets),
      dispatchPlans: this.cloneMap(this.dispatchPlans),
      dispatchOrders: this.cloneMap(this.dispatchOrders),
      chargingSessions: this.cloneMap(this.chargingSessions),
      notificationLogs: this.cloneMap(this.notificationLogs),
      smsRetryTasks: this.cloneMap(this.smsRetryTasks),
      scenarioParameters: this.cloneMap(this.scenarioParameters),
    };
  }

  private cloneMap<T>(map: Map<string, T>): Map<string, T> {
    return new Map(Array.from(map, ([id, value]) => [id, cloneValue(value)]));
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
    this.restoreVehicleReferences();
  }

  private collectionKeys(): CollectionKey[] {
    return [
      'users',
      'sessions',
      'hubs',
      'vehicles',
      'parkingSlots',
      'chargingPorts',
      'reservations',
      'trips',
      'parkingTickets',
      'chargingSchedules',
      'alerts',
      'incidentTickets',
      'dispatchPlans',
      'dispatchOrders',
      'chargingSessions',
      'notificationLogs',
      'smsRetryTasks',
      'scenarioParameters',
    ];
  }

  close(): void {
    this.database.close();
  }
}
