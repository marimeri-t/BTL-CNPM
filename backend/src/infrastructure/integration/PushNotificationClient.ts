export interface PushPayload {
  userId: string;
  title: string;
  body: string;
}

export class PushNotificationClient {
  async sendPush(payload: PushPayload): Promise<boolean> {
    // TODO: Integrate FCM / WebPush provider
    console.log(`[MockPush] -> ${payload.userId}: ${payload.title} - ${payload.body}`);
    return true;
  }
}
