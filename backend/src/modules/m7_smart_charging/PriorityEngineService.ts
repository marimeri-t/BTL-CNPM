import { v4 as uuidv4 } from 'uuid';
import { DataStore, StoredChargingScheduleRecord } from '../../infrastructure/persistence/DataStore';
import { ChargingPort, ChargingSchedule, Hub, SharedVehicle, Vehicle } from '../../shared_core/entities';
import { PortStatus, ScheduleStatus } from '../../shared_core/enums';
import { PriorityCriteria, ScheduleProposalItem } from './PriorityCriteria';

export class PriorityEngineService {
  private criteria: PriorityCriteria = new PriorityCriteria();

  constructor(private readonly store: DataStore = DataStore.getInstance()) {}

  updateWeights(wBattery: number, wTime: number): void {
    this.criteria = new PriorityCriteria(wBattery, wTime);
  }

  getCriteria(): PriorityCriteria {
    return this.criteria;
  }

  calculatePriorityScore(vehicle: Vehicle, minutesToPickup: number): number {
    const batteryUrgency = (100 - vehicle.batteryLevel) / 100;
    const timeUrgency = Math.max(0, 1 - minutesToPickup / 120);
    const score =
      this.criteria.wBattery * batteryUrgency * 100 +
      this.criteria.wTime * timeUrgency * 100 +
      this.criteria.bonusScore;
    return Math.round(score * 100) / 100;
  }

  checkPortSufficiency(vehicles: Vehicle[], ports: ChargingPort[]): boolean {
    const usablePorts = ports.filter(
      (p) => p.status === PortStatus.AVAILABLE || p.status === PortStatus.IDLE,
    );
    return usablePorts.length >= vehicles.length;
  }

  validateConflicts(items: ScheduleProposalItem[]): string[] {
    const conflicts: string[] = [];
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        if (items[i].isOverlappingWith(items[j])) {
          conflicts.push(
            `Conflict on port ${items[i].portId} between ${items[i].vehicleId} and ${items[j].vehicleId}`,
          );
        }
      }
    }
    return conflicts;
  }

  generateProposal(hub: Hub): { schedule: ChargingSchedule; items: ScheduleProposalItem[] } {
    const vehicles = this.store
      .findAll<SharedVehicle>('vehicles')
      .filter((v) => v.currentHub?.hubId === hub.hubId && v.batteryLevel < 80);

    const ports = this.store
      .findAll<ChargingPort>('chargingPorts')
      .filter(
        (p) => p.hubId === hub.hubId && (p.status === PortStatus.AVAILABLE || p.status === PortStatus.IDLE),
      );

    const scored = vehicles
      .map((v) => ({ vehicle: v, score: this.calculatePriorityScore(v, 30) }))
      .sort((a, b) => b.score - a.score);

    const now = new Date();
    const items: ScheduleProposalItem[] = [];
    scored.forEach((entry, idx) => {
      const port = ports[idx];
      if (!port) return;
      items.push(
        new ScheduleProposalItem(
          entry.vehicle.vehicleId,
          port.portId,
          entry.score,
          now,
          new Date(now.getTime() + 45 * 60 * 1000),
        ),
      );
    });

    const sufficient = this.checkPortSufficiency(vehicles, ports);
    const schedule = new ChargingSchedule(
      uuidv4(),
      'OPERATOR_SYSTEM',
      items[0]?.vehicleId ?? 'NONE',
      hub.hubId,
      items[0]?.portId ?? 'NONE',
      now,
      new Date(now.getTime() + 45 * 60 * 1000),
      sufficient ? ScheduleStatus.PROPOSED : ScheduleStatus.INSUFFICIENT_PORT,
    );

    return { schedule, items };
  }

  applyOfficialSchedule(schedule: ChargingSchedule): boolean {
    if (schedule.status === ScheduleStatus.CONFLICT || schedule.status === ScheduleStatus.INSUFFICIENT_PORT) {
      return false;
    }
    schedule.status = ScheduleStatus.APPLIED;
    this.store.save<StoredChargingScheduleRecord>('chargingSchedules', schedule.scheduleId, {
      schedule,
      notifyStatus: 'NONE',
    });
    return true;
  }
}
