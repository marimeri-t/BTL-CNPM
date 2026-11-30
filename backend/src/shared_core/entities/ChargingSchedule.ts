import { ScheduleStatus } from '../enums';

export class ChargingSchedule {
  constructor(
    public readonly scheduleId: string,
    public readonly studentId: string,
    public readonly vehicleId: string,
    public readonly hubId: string,
    public readonly portId: string,
    public startTime: Date,
    public endTime: Date,
    public status: ScheduleStatus = ScheduleStatus.PENDING,
  ) {}

  getScheduleId(): string {
    return this.scheduleId;
  }

  getStartTime(): Date {
    return this.startTime;
  }

  getEndTime(): Date {
    return this.endTime;
  }

  cancelSchedule(): void {
    // TODO: Release reserved charging port and persist CANCELLED status in DataStore
    this.status = ScheduleStatus.CANCELLED;
  }
}
