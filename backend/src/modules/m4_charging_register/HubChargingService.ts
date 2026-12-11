import { v4 as uuidv4 } from 'uuid';
import { DataStore, StoredChargingScheduleRecord } from '../../infrastructure/persistence/DataStore';
import { ChargingPort, ChargingSchedule } from '../../shared_core/entities';
import { PortStatus, ScheduleStatus } from '../../shared_core/enums';

export class HubChargingService {
  constructor(private readonly store: DataStore = DataStore.getInstance()) {}

  findAvailablePorts(hubId: string, portType?: string): ChargingPort[] {
    return this.store.findAll<ChargingPort>('chargingPorts').filter((p) => {
      if (p.hubId !== hubId || p.status !== PortStatus.AVAILABLE) return false;
      if (portType && p.portType !== portType) return false;
      return true;
    });
  }

  checkPortAvailability(portId: string, startTime: Date): boolean {
    const port = this.store.findById<ChargingPort>('chargingPorts', portId);
    if (!port || port.status !== PortStatus.AVAILABLE) {
      return false;
    }

    const activeStatuses = new Set([
      ScheduleStatus.CONFIRMED,
      ScheduleStatus.APPLIED,
      ScheduleStatus.ACTIVE,
    ]);
    for (const rec of this.store.findAll<StoredChargingScheduleRecord>('chargingSchedules')) {
      const s = rec.schedule;
      if (
        s.portId === portId &&
        activeStatuses.has(s.status) &&
        s.startTime <= startTime &&
        s.endTime >= startTime
      ) {
        return false;
      }
    }
    return true;
  }

  calculateChargingDurationMinutes(
    currentBattery: number,
    targetBattery: number,
    portId: string,
  ): number {
    if (currentBattery >= targetBattery) {
      throw new Error('currentBattery must be less than targetBattery');
    }
    const port = this.store.findById<ChargingPort>('chargingPorts', portId);
    const powerKw = port?.powerOutput ?? 7.4;
    const kwhNeeded = ((targetBattery - currentBattery) / 100) * 3.5;
    return Math.max(15, Math.ceil((kwhNeeded / powerKw) * 60));
  }

  registerChargingSchedule(
    studentId: string,
    vehicleId: string,
    hubId: string,
    portId: string,
    startTime: Date,
    durationMinutes: number,
  ): ChargingSchedule {
    if (startTime.getTime() < Date.now() - 60_000) {
      throw new Error('startTime must be >= now');
    }

    return this.store.withTransaction(() => {
      if (!this.checkPortAvailability(portId, startTime)) {
        throw new Error('Charging port is no longer available at the requested time');
      }

      const scheduleId = uuidv4();
      const endTime = new Date(startTime.getTime() + durationMinutes * 60 * 1000);

      const port = this.store.findById<ChargingPort>('chargingPorts', portId)!;
      port.updateStatus(PortStatus.RESERVED);
      this.store.save('chargingPorts', portId, port);

      const schedule = new ChargingSchedule(
        scheduleId,
        studentId,
        vehicleId,
        hubId,
        portId,
        startTime,
        endTime,
        ScheduleStatus.CONFIRMED,
      );
      this.store.save<StoredChargingScheduleRecord>('chargingSchedules', scheduleId, {
        schedule,
        notifyStatus: 'NONE',
      });
      return schedule;
    }, `port:${portId}`);
  }
  cancelChargingSchedule(studentId: string, scheduleId: string, _reason?: string): ChargingSchedule {
    const found = this.store.findById<StoredChargingScheduleRecord>('chargingSchedules', scheduleId);
    if (!found) {
      throw new Error('Không tìm thấy lịch sạc.');
    }
    const portId = found.schedule.portId;

    return this.store.withTransaction(() => {
      const rec = this.store.findById<StoredChargingScheduleRecord>('chargingSchedules', scheduleId);
      if (!rec) {
        throw new Error('Không tìm thấy lịch sạc.');
      }
      const schedule = rec.schedule;

      if (schedule.studentId !== studentId) {
        throw new Error('Bạn không có quyền hủy lịch sạc này.');
      }
      if (schedule.status === ScheduleStatus.CANCELLED) {
        throw new Error('Lịch sạc này đã được hủy trước đó.');
      }
      if (schedule.status !== ScheduleStatus.CONFIRMED && schedule.status !== ScheduleStatus.APPLIED) {
        throw new Error('Lịch sạc đang hoặc đã sạc xong, không thể hủy.');
      }

      schedule.status = ScheduleStatus.CANCELLED;
      this.store.save<StoredChargingScheduleRecord>('chargingSchedules', scheduleId, rec);

      const port = this.store.findById<ChargingPort>('chargingPorts', portId);
      if (port && port.status === PortStatus.RESERVED) {
        port.updateStatus(PortStatus.AVAILABLE);
        this.store.save('chargingPorts', portId, port);
      }
      return schedule;
    }, `port:${portId}`);
  }
}
