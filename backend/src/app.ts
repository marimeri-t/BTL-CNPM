import express from 'express';
import cors from 'cors';
import { DataStore } from './infrastructure/persistence/DataStore';
import { SeedData } from './infrastructure/persistence/SeedData';
import { AuthController } from './api/AuthController';
import { SearchController } from './api/SearchController';
import { ReservationControllers } from './api/ReservationControllers';
import { ChargingScheduleController } from './api/ChargingScheduleController';
import { MonitoringController } from './api/MonitoringController';
import { MonitoringHubMonitor } from './modules/m5_monitoring/MonitoringHubMonitor';
import { DispatchController, IncidentController } from './api/DispatchAndIncidentControllers';
import { SmartChargingController } from './api/SmartChargingController';
import { SimulationController } from './api/SimulationController';

export function createApp() {
  const store = DataStore.getInstance();
  SeedData.seed(store);
  const hubMonitor = new MonitoringHubMonitor(store);
  hubMonitor.runAlertCheck();

  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'smart-e-mobility-hub-backend',
      storage: 'in-memory-ram',
      hubs: store.hubs.size,
      vehicles: store.vehicles.size,
    });
  });

  // Internal Dev/Demo Reset Endpoint to restore initial RAM seed state
  app.post('/api/dev/reset-data', (_req, res) => {
    SeedData.resetAndSeed(store);
    hubMonitor.runAlertCheck();
    res.json({
      success: true,
      message: 'In-memory DataStore reset and re-seeded for VNU-HCM demo',
      counts: {
        users: store.users.size,
        hubs: store.hubs.size,
        vehicles: store.vehicles.size,
        parkingSlots: store.parkingSlots.size,
        chargingPorts: store.chargingPorts.size,
      },
    });
  });

  app.use('/api/auth', new AuthController().router);
  app.use('/api/search', new SearchController().router);
  app.use('/api/reservations', new ReservationControllers().router);
  app.use('/api/charging', new ChargingScheduleController().router);
  app.use('/api', new MonitoringController(hubMonitor).router);
  app.use('/api/dispatch', new DispatchController().router);
  app.use('/api/incidents', new IncidentController().router);
  app.use('/api/smart-charging', new SmartChargingController().router);
  app.use('/api/simulation', new SimulationController().router);

  return app;
}
