export class IoTIntegrationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'IoTIntegrationError';
  }
}

export class IoTLockService {
  constructor(
    private readonly simulatorBaseUrl: string = process.env.IOT_SIMULATOR_URL || 'http://localhost:4100',
  ) {}

  async lockVehicle(vehicleId: string, parkingSlotId?: string): Promise<boolean> {
    try {
      const res = await fetch(`${this.simulatorBaseUrl}/api/iot/lock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vehicleId, parkingSlotId }),
        signal: AbortSignal.timeout(5000),
      });
      return res.ok;
    } catch (error) {
      throw new IoTIntegrationError('Không thể kết nối bộ điều khiển khóa IoT.', { cause: error });
    }
  }

  async unlockVehicle(vehicleId: string, parkingSlotId?: string): Promise<boolean> {
    try {
      const res = await fetch(`${this.simulatorBaseUrl}/api/iot/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vehicleId, parkingSlotId }),
        signal: AbortSignal.timeout(5000),
      });
      return res.ok;
    } catch (error) {
      throw new IoTIntegrationError('Không thể kết nối bộ điều khiển khóa IoT.', { cause: error });
    }
  }
}
