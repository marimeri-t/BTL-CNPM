import { describe, it, expect, beforeEach } from 'vitest';
import { DataStore } from '../backend/src/infrastructure/persistence/DataStore';
import { SeedData } from '../backend/src/infrastructure/persistence/SeedData';
import { MonitoringHubMonitor } from '../backend/src/modules/m5_monitoring/MonitoringHubMonitor';
import { AlertService } from '../backend/src/modules/m5_monitoring/AlertService';
import { AlertLevel } from '../backend/src/shared_core/enums';

describe('Module 5: Network Monitoring & Overload Alerts (TC-M5-01 .. TC-M5-10)', () => {
  let store: DataStore;

  beforeEach(() => {
    store = new DataStore();
    SeedData.seed(store);
  });

  it('TC-M5-01: Evaluates NORMAL, ATTENTION (>0.70), and OVERLOAD (>=0.90) thresholds', () => {
    const monitor = new MonitoringHubMonitor(store, new AlertService(store));
    expect(monitor.evaluateAlertLevel(0.70)).toBe(AlertLevel.NORMAL);
    expect(monitor.evaluateAlertLevel(0.75)).toBe(AlertLevel.ATTENTION);
    expect(monitor.evaluateAlertLevel(0.90)).toBe(AlertLevel.OVERLOAD);
  });
});
