import { Location } from './Location';

export class Hub {
  private availableVehicleCount = 0;
  private freeSlotCount = 0;
  private freePortCount = 0;
  private totalVehicles = 0;

  constructor(
    public readonly hubId: string,
    public name: string,
    public capacity: number,
    public currentCount: number,
    public minVehicleThreshold: number,
    public isAvailable: boolean,
    public location: Location,
    public lastUpdated: Date = new Date(),
  ) {}

  setCounts(counts: {
    availableVehicles?: number;
    freeSlots?: number;
    freePorts?: number;
    totalVehicles?: number;
  }): void {
    if (counts.availableVehicles !== undefined) this.availableVehicleCount = counts.availableVehicles;
    if (counts.freeSlots !== undefined) this.freeSlotCount = counts.freeSlots;
    if (counts.freePorts !== undefined) this.freePortCount = counts.freePorts;
    if (counts.totalVehicles !== undefined) this.totalVehicles = counts.totalVehicles;
  }

  getAvailableVehicleCount(): number {
    return this.availableVehicleCount;
  }

  getFreeSlotCount(): number {
    return this.freeSlotCount;
  }

  getFreePortCount(): number {
    return this.freePortCount;
  }

  getVehicleUsageRate(): number {
    if (this.totalVehicles <= 0) {
      return this.capacity > 0 ? this.currentCount / this.capacity : 0;
    }
    return (this.totalVehicles - this.availableVehicleCount) / this.totalVehicles;
  }

  setMinVehicleThreshold(minCount: number): void {
    this.minVehicleThreshold = minCount;
    this.lastUpdated = new Date();
  }

  isBelowMinThreshold(): boolean {
    return this.availableVehicleCount < this.minVehicleThreshold;
  }

  getDeficitCount(): number {
    return Math.max(0, this.minVehicleThreshold - this.availableVehicleCount);
  }

  getSurplusCount(): number {
    return Math.max(0, this.availableVehicleCount - this.minVehicleThreshold);
  }

  checkAvailableSlot(count: number): boolean {
    return this.freeSlotCount >= count;
  }

  reserveSlots(count: number): void {
    // TODO: Persist slot reservation decrement in DataStore transaction
    this.freeSlotCount = Math.max(0, this.freeSlotCount - count);
  }

  releaseSlots(count: number): void {
    // TODO: Persist slot release increment in DataStore transaction
    this.freeSlotCount += count;
  }

  reserveCapacity(count: number): boolean {
    if (this.currentCount + count > this.capacity) {
      return false;
    }
    this.currentCount += count;
    this.lastUpdated = new Date();
    return true;
  }

  releaseCapacity(count: number): void {
    this.currentCount = Math.max(0, this.currentCount - count);
    this.lastUpdated = new Date();
  }

  checkAvailability(): boolean {
    return this.isAvailable && this.currentCount < this.capacity;
  }
}
