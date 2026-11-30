import { MonitoringHubMonitor, SensorSnapshot } from './MonitoringHubMonitor';

export class SensorGateway {
  constructor(private readonly hubMonitor: MonitoringHubMonitor = new MonitoringHubMonitor()) {}

  onData(snapshot: SensorSnapshot): void {
    this.hubMonitor.receiveSensorData(snapshot);
  }
}
