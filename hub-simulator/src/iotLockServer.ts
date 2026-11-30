import express from 'express';
import { SensorSimulator } from './SensorSimulator';

export function createIotLockServer(simulator: SensorSimulator) {
  const app = express();
  app.use(express.json());

  app.post('/api/iot/lock', (req, res) => {
    const { vehicleId, parkingSlotId } = req.body;
    const device = simulator.devices.find((d) => d.deviceId === vehicleId);
    if (device) {
      device.locked = true;
    }
    console.log(`[IoTLockServer] LOCKED vehicle=${vehicleId} slot=${parkingSlotId ?? 'N/A'}`);
    res.json({ success: true, locked: true, vehicleId, parkingSlotId });
  });

  app.post('/api/iot/unlock', (req, res) => {
    const { vehicleId, parkingSlotId } = req.body;
    const device = simulator.devices.find((d) => d.deviceId === vehicleId);
    if (device) {
      device.locked = false;
    }
    console.log(`[IoTLockServer] UNLOCKED vehicle=${vehicleId} slot=${parkingSlotId ?? 'N/A'}`);
    res.json({ success: true, locked: false, vehicleId, parkingSlotId });
  });

  app.get('/api/iot/devices', (_req, res) => {
    res.json({ success: true, devices: simulator.devices });
  });

  return app;
}
