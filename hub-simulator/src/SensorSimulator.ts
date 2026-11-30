import { Device, DeviceType, SensorSnapshot } from './models';

export class SensorSimulator {
  private timer: NodeJS.Timeout | null = null;
  public readonly devices: Device[] = [
    // HUB_KTX_A - KTX Khu A
    { deviceId: 'VEH_001', deviceType: DeviceType.VEHICLE, hubId: 'HUB_KTX_A', status: 'AVAILABLE', batteryLevel: 88, locked: true },
    { deviceId: 'VEH_002', deviceType: DeviceType.VEHICLE, hubId: 'HUB_KTX_A', status: 'AVAILABLE', batteryLevel: 65, locked: true },
    { deviceId: 'HUB_KTX_A_SLOT_1', deviceType: DeviceType.PARKING_SLOT, hubId: 'HUB_KTX_A', status: 'AVAILABLE' },
    { deviceId: 'PORT_A1', deviceType: DeviceType.CHARGING_PORT, hubId: 'HUB_KTX_A', status: 'AVAILABLE' },
    // HUB_KTX_B - KTX Khu B
    { deviceId: 'VEH_003', deviceType: DeviceType.VEHICLE, hubId: 'HUB_KTX_B', status: 'CHARGING', batteryLevel: 15, locked: true },
    { deviceId: 'VEH_004', deviceType: DeviceType.VEHICLE, hubId: 'HUB_KTX_B', status: 'AVAILABLE', batteryLevel: 92, locked: true },
    { deviceId: 'HUB_KTX_B_SLOT_1', deviceType: DeviceType.PARKING_SLOT, hubId: 'HUB_KTX_B', status: 'AVAILABLE' },
    { deviceId: 'PORT_B1', deviceType: DeviceType.CHARGING_PORT, hubId: 'HUB_KTX_B', status: 'ACTIVE' },
    // HUB_METRO - Ga Metro Suoi Tien
    { deviceId: 'VEH_005', deviceType: DeviceType.VEHICLE, hubId: 'HUB_METRO', status: 'AVAILABLE', batteryLevel: 79, locked: true },
    { deviceId: 'HUB_METRO_SLOT_1', deviceType: DeviceType.PARKING_SLOT, hubId: 'HUB_METRO', status: 'AVAILABLE' },
    { deviceId: 'PORT_M1', deviceType: DeviceType.CHARGING_PORT, hubId: 'HUB_METRO', status: 'AVAILABLE' },
  ];

  constructor(
    private readonly telemetryUrl: string = process.env.BACKEND_TELEMETRY_URL || 'http://localhost:4000/api/telemetry',
    private readonly intervalMs: number = Number(process.env.TICK_INTERVAL_MS ?? 5000),
  ) {}

  start(): void {
    this.stop();
    console.log(`[SensorSimulator] Starting telemetry loop every ${this.intervalMs}ms -> ${this.telemetryUrl}`);
    this.timer = setInterval(() => {
      void this.tick();
    }, this.intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async tick(): Promise<SensorSnapshot> {
    // Simulate realistic battery charge/drain progression
    for (const dev of this.devices) {
      if (dev.deviceType === DeviceType.VEHICLE && dev.batteryLevel !== undefined) {
        if (dev.status === 'CHARGING') {
          dev.batteryLevel = Math.min(100, dev.batteryLevel + 2);
          if (dev.batteryLevel >= 100) dev.status = 'AVAILABLE';
        } else if (dev.status === 'IN_USE') {
          dev.batteryLevel = Math.max(5, dev.batteryLevel - 1);
        }
      }
    }

    const snapshot: SensorSnapshot = {
      timestamp: new Date().toISOString(),
      devices: this.devices,
    };

    try {
      await fetch(this.telemetryUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(snapshot),
      });
    } catch {
      // Backend may not be running yet; keep simulator alive
    }
    return snapshot;
  }
}
