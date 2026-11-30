import { SlotStatus } from '../enums';

export class ParkingSlot {
  constructor(
    public readonly slotId: string,
    public readonly hubId: string,
    public status: SlotStatus = SlotStatus.AVAILABLE,
    public lastUpdated: Date = new Date(),
  ) {}

  updateState(status: string, timestamp: Date): void {
    this.status = status as SlotStatus;
    this.lastUpdated = timestamp;
  }
}
