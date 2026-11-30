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

  createOrUpdateAlert(hub: Hub, rate: number, level: AlertLevel): Alert {
    const existing = this.findOpenAlert(hub);
    if (existing) {
      existing.usageRate = rate;
      existing.level = level;
      this.store.save('alerts', existing.alertId, existing);
      if (level === AlertLevel.OVERLOAD) {
        this.notifyOperators(existing);
      }
      return existing;
    }

    const alert: Alert = {
      alertId: uuidv4(),
      hubId: hub.hubId,
      usageRate: rate,
      level,
      status: 'OPEN',
      createdAt: new Date().toISOString(),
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

  acknowledgeAlert(alertId: string): void {
    const alert = this.store.findById<Alert>('alerts', alertId);
    if (alert) {
      alert.status = 'ACKNOWLEDGED';
      this.store.save('alerts', alertId, alert);
    }
  }

  notifyOperators(alert: Alert): void {
    WebSocketBroadcaster.broadcast(
      alert.level === AlertLevel.OVERLOAD ? 'OPERATOR_OVERLOAD_POPUP' : 'OPERATOR_ALERT',
      alert,
    );
  }
}
