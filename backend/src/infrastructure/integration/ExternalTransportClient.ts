import { DispatchOrder, ITransportService } from '../../modules/m6_dispatch_incident/types';

export class ExternalTransportClient implements ITransportService {
  async sendDispatchOrder(order: DispatchOrder): Promise<boolean> {
    // TODO: Call external logistics/transport HTTPS API to schedule vehicle relocation
    console.log(
      `[MockTransport] Dispatch order ${order.orderId}: ${order.vehicleIds.length} vehicles ${order.sourceHubId} -> ${order.targetHubId}`,
    );
    return true;
  }

  async requestEmergencySupport(vehicleId: string, location: string): Promise<void> {
    // TODO: Send emergency roadside assistance request to external transport partner
    console.log(`[MockTransport] Emergency support requested for ${vehicleId} at ${location}`);
  }
}
