import { VehicleStatus } from '../enums';
import { Hub } from './Hub';
import { ParkingSlot } from './ParkingSlot';

export abstract class Vehicle {
  constructor(
    public readonly vehicleId: string,
    public name: string,
    public licensePlate: string,
    public batteryLevel: number,
    public status: VehicleStatus,
    public currentHub: Hub | null = null,
    public currentSlot: ParkingSlot | null = null,
    public lastUpdated: Date = new Date(),
  ) {}

  isRentable(minBattery = 20): boolean {
    return this.status === VehicleStatus.AVAILABLE && this.batteryLevel > minBattery;
  }

  estimateRangeKm(): number {
    // TODO: Refine range estimation per vehicle model (currently ~0.8 km per 1% battery)
    return Math.round(this.batteryLevel * 0.8 * 10) / 10;
  }

  updateState(status: string, batteryLevel: number, timestamp: Date): void {
    this.status = status as VehicleStatus;
    this.batteryLevel = batteryLevel;
    this.lastUpdated = timestamp;
  }

  updateStatus(status: VehicleStatus): void {
    this.status = status;
    this.lastUpdated = new Date();
  }

  updateLocation(hub: Hub): void {
    this.currentHub = hub;
    this.lastUpdated = new Date();
  }

  checkBattery(): boolean {
    return this.batteryLevel > 20;
  }
}

export class SharedVehicle extends Vehicle {
  constructor(
    vehicleId: string,
    name: string,
    licensePlate: string,
    batteryLevel: number,
    status: VehicleStatus = VehicleStatus.AVAILABLE,
    currentHub: Hub | null = null,
    currentSlot: ParkingSlot | null = null,
    lastUpdated: Date = new Date(),
  ) {
    super(vehicleId, name, licensePlate, batteryLevel, status, currentHub, currentSlot, lastUpdated);
  }
}
