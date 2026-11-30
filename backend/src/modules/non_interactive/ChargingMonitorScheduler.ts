import { DataStore, StoredChargingScheduleRecord } from '../../infrastructure/persistence/DataStore';
import { ScheduleStatus } from '../../shared_core/enums';
import { ChargingAlertController } from './ChargingAlertController';

export class ChargingMonitorScheduler {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly store: DataStore = DataStore.getInstance(),
    private readonly alertController: ChargingAlertController = new ChargingAlertController(),
  ) {}

  startMonitoring(intervalMs = 60_000): void {
    this.stopMonitoring();
    this.timer = setInterval(() => {
      void this.scanActiveChargingSessions();
    }, intervalMs);
  }

  stopMonitoring(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async scanActiveChargingSessions(): Promise<void> {
    const activeRecords = this.store
      .findAll<StoredChargingScheduleRecord>('chargingSchedules')
      .filter((r) => r.schedule.status === ScheduleStatus.ACTIVE);

    const now = Date.now();
    for (const rec of activeRecords) {
      const diffMin = Math.round((rec.schedule.endTime.getTime() - now) / 60_000);

      if (diffMin <= 10 && diffMin > 0 && rec.notifyStatus === 'NONE') {
        await this.alertController.handleNearingEndWarning(rec.schedule.scheduleId, diffMin);
      }

      if (diffMin <= -15 && rec.notifyStatus !== 'OVERDUE_ALERTED') {
        await this.alertController.handleOverdueSessionEvent(rec.schedule.scheduleId, Math.abs(diffMin));
      }
    }
  }

  async onBatteryFullSignal(portId: string, batteryLevel: number): Promise<void> {
    if (batteryLevel < 100) return;
    const match = this.store
      .findAll<StoredChargingScheduleRecord>('chargingSchedules')
      .find((r) => r.schedule.portId === portId && r.schedule.status === ScheduleStatus.ACTIVE);

    if (match) {
      await this.alertController.handleBatteryFullEvent(match.schedule.scheduleId, portId);
    }
  }
}
