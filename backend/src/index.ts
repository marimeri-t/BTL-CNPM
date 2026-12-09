import http from 'node:http';
import { WebSocketServer } from 'ws';
import { createApp } from './app';
import { WebSocketBroadcaster } from './infrastructure/integration/WebSocketBroadcaster';
import { ChargingMonitorScheduler } from './modules/non_interactive/ChargingMonitorScheduler';
import { SmsRetryQueueManager } from './modules/non_interactive/SmsRetryQueueManager';
import { VehicleReservationService } from './modules/m3_reservation/VehicleReservationService';
import { PersonalParkingService } from './modules/m3_reservation/PersonalParkingService';

const PORT = Number(process.env.PORT ?? 4000);

const app = createApp();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
WebSocketBroadcaster.attach(wss);

// Start Non-Interactive Background Schedulers
const chargingMonitor = new ChargingMonitorScheduler();
const smsRetryManager = new SmsRetryQueueManager();
const reservationService = new VehicleReservationService();
const personalParkingService = new PersonalParkingService();

chargingMonitor.startMonitoring(60_000);
smsRetryManager.startRetryWorker(60_000);
setInterval(() => {
  reservationService.expireTimedOutReservations();
  personalParkingService.expireTimedOutParkingTickets();
}, 60_000);

server.listen(PORT, () => {
  console.log(`[Backend] Smart E-Mobility Hub API & WS (SQLite) listening on http://localhost:${PORT}`);
});
