export const DEFAULT_W_BATTERY = 0.60;
export const DEFAULT_W_TIME = 0.40;

export class PriorityCriteria {
  constructor(
    public wBattery: number = DEFAULT_W_BATTERY,
    public wTime: number = DEFAULT_W_TIME,
    public bonusScore: number = 0,
  ) {
    if (Math.abs(wBattery + wTime - 1.0) > 1e-6) {
      throw new Error('Constraint violated: wBattery + wTime must equal 1.0');
    }
  }
}

export class ScheduleProposalItem {
  constructor(
    public readonly vehicleId: string,
    public readonly portId: string,
    public readonly priorityScore: number,
    public readonly startTime: Date,
    public readonly endTime: Date,
  ) {}

  isOverlappingWith(other: ScheduleProposalItem): boolean {
    if (this.portId !== other.portId) return false;
    return this.startTime < other.endTime && other.startTime < this.endTime;
  }
}
