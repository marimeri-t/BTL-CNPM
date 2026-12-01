import { v4 as uuidv4 } from 'uuid';
import { DataStore } from '../../infrastructure/persistence/DataStore';
import { WebSocketBroadcaster } from '../../infrastructure/integration/WebSocketBroadcaster';
import { Hub } from '../../shared_core/entities';
import { AlertLevel } from '../../shared_core/enums';

export interface Alert {
  alertId: string;
  hubId: string;
  usageRate: number;
  level: AlertLevel;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  createdAt: string;
  lastDetectedAt: string;
  resolvedAt?: string | null;
}

export class AlertService {
  constructor(private readonly store: DataStore = DataStore.getInstance()) {}

  findOpenAlert(hub: Hub): Alert | null {
    const openAlerts = this.store
      .findAll<Alert>('alerts')
      .filter((a) => a.hubId === hub.hubId && a.status === 'OPEN')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return openAlerts[0] ?? null;
  }

  findAlertById(alertId: string): Alert | undefined {
    return this.store.findById<Alert>('alerts', alertId);
  }

  createOrUpdateAlert(hub: Hub, rate: number, level: AlertLevel): Alert {
    const existing = this.findOpenAlert(hub);
    if (existing) {
      existing.usageRate = rate;
      existing.level = level;
      existing.lastDetectedAt = new Date().toISOString();
      this.store.save('alerts', existing.alertId, existing);
      return existing;
    }

    const detectedAt = new Date().toISOString();
    const alert: Alert = {
      alertId: uuidv4(),
      hubId: hub.hubId,
      usageRate: rate,
      level,
      status: 'OPEN',
      createdAt: detectedAt,
      lastDetectedAt: detectedAt,
    };
    this.store.save('alerts', alert.alertId, alert);
    this.notifyOperators(alert);
    return alert;
  }

  getOpenAlertsSorted(): Alert[] {
    return this.store
      .findAll<Alert>('alerts')
      .filter((a) => a.status === 'OPEN')
      .sort((a, b) => b.usageRate - a.usageRate || b.createdAt.localeCompare(a.createdAt));
  }

  resolveAlert(alert: Alert): void {
    alert.status = 'RESOLVED';
    alert.resolvedAt = new Date().toISOString();
    this.store.save('alerts', alert.alertId, alert);
  }

  notifyOperators(alert: Alert): void {
    WebSocketBroadcaster.broadcast(
      alert.level === AlertLevel.OVERLOAD ? 'OPERATOR_OVERLOAD_POPUP' : 'OPERATOR_ALERT',
      alert,
    );
  }
}
