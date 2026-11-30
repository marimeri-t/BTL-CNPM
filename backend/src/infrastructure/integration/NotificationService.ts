import { PushNotificationClient } from './PushNotificationClient';
import { SmsGatewayClient } from './SmsGatewayClient';

export class NotificationService {
  constructor(
    private readonly pushClient: PushNotificationClient = new PushNotificationClient(),
    private readonly smsClient: SmsGatewayClient = new SmsGatewayClient(),
  ) {}

  async notifyUser(
    userId: string,
    phoneNumber: string,
    title: string,
    message: string,
  ): Promise<{ pushOk: boolean; smsOk: boolean }> {
    const pushOk = await this.pushClient.sendPush({ userId, title, body: message });
    const smsOk = await this.smsClient.sendSms({ phoneNumber, message });
    return { pushOk, smsOk };
  }
}
