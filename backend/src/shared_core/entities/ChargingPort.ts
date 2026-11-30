import { PortStatus } from '../enums';

export class ChargingPort {
  constructor(
    public readonly portId: string,
    public readonly portNumber: string,
    public readonly hubId: string,
    public readonly portType: string,
    public readonly powerOutput: number,
    public status: PortStatus = PortStatus.AVAILABLE,
    public lastUpdated: Date = new Date(),
  ) {}

  isOccupied(): boolean {
    return (
      this.status === PortStatus.OCCUPIED ||
      this.status === PortStatus.ACTIVE ||
      this.status === PortStatus.RESERVED
    );
  }

  updateState(status: string, timestamp: Date): void {
    this.status = status as PortStatus;
    this.lastUpdated = timestamp;
  }

  updateStatus(status: PortStatus): void {
    this.status = status;
    this.lastUpdated = new Date();
  }

  stopSafetySession(): void {
    // TODO: Send IoT power cutoff command and transition port to IDLE/MAINTENANCE safely
    this.status = PortStatus.IDLE;
    this.lastUpdated = new Date();
  }
}
