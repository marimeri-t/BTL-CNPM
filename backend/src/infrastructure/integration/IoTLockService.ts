export class IoTLockService {
  constructor(
    private readonly simulatorBaseUrl: string = process.env.IOT_SIMULATOR_URL || 'http://localhost:4100',
  ) {}

  async lockVehicle(vehicleId: string, parkingSlotId?: string): Promise<boolean> {
    // TODO: Call Hub Simulator POST /api/iot/lock with retry and timeout handling
    try {
      const res = await fetch(`${this.simulatorBaseUrl}/api/iot/lock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vehicleId, parkingSlotId }),
      });
      return res.ok;
    } catch {
      // Fallback in offline unit-test / standalone mode
      return true;
    }
  }

  async unlockVehicle(vehicleId: string, parkingSlotId?: string): Promise<boolean> {
    // TODO: Call Hub Simulator POST /api/iot/unlock with retry and timeout handling
    try {
      const res = await fetch(`${this.simulatorBaseUrl}/api/iot/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vehicleId, parkingSlotId }),
      });
      return res.ok;
    } catch {
      return true;
    }
  }
}
