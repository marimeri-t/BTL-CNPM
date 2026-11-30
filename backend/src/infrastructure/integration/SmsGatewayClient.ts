export interface SmsPayload {
  phoneNumber: string;
  message: string;
}

export class SmsGatewayClient {
  async sendSms(payload: SmsPayload): Promise<boolean> {
    // TODO: Integrate external SMS Gateway HTTPS API
    console.log(`[MockSMS] -> ${payload.phoneNumber}: ${payload.message}`);
    return true;
  }
}
