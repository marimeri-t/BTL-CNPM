import { v4 as uuidv4 } from 'uuid';
import {
  DataStore,
  NotificationLog,
  StoredChargingScheduleRecord,
} from '../../infrastructure/persistence/DataStore';
import { PushNotificationClient } from '../../infrastructure/integration/PushNotificationClient';
import { SmsGatewayClient } from '../../infrastructure/integration/SmsGatewayClient';
import { WebSocketBroadcaster } from '../../infrastructure/integration/WebSocketBroadcaster';
import { ChargingPort } from '../../shared_core/entities';
import { PortStatus } from '../../shared_core/enums';
import { NotificationMessage, SmsRetryQueueManager } from './SmsRetryQueueManager';

export class ChargingNotificationService {
  constructor(
    private readonly store: DataStore = DataStore.getInstance(),
    private readonly pushClient: PushNotificationClient = new PushNotificationClient(),
    private readonly smsClient: SmsGatewayClient = new SmsGatewayClient(),
    private readonly retryQueue: SmsRetryQueueManager = new SmsRetryQueueManager(smsClient),
  ) {}

  fetchSessionDetails(sessionId: string) {
    const rec = this.store.findById<StoredChargingScheduleRecord>('chargingSchedules', sessionId);
    if (!rec) return undefined;
    return {
      schedule_id: rec.schedule.scheduleId,
      student_id: rec.schedule.studentId,
      vehicle_id: rec.schedule.vehicleId,
      hub_id: rec.schedule.hubId,
      port_id: rec.schedule.portId,
      start_time: rec.schedule.startTime.toISOString(),
      end_time: rec.schedule.endTime.toISOString(),
      status: rec.schedule.status,
      notify_status: rec.notifyStatus,
    };
  }

  fetchStudentContact(studentId: string) {
    const record = this.store.users.get(studentId);
    if (!record) return undefined;
    return {
      user_id: record.user.getUserId(),
      full_name: record.user.getFullName(),
      phone_number: record.user.getPhoneNumber(),
    };
  }

  buildMessage(
    sessionId: string,
    userId: string,
    phoneNumber: string,
    title: string,
    body: string,
    portId?: string,
  ): NotificationMessage {
    return { sessionId, userId, phoneNumber, title, body, portId };
  }

  async dispatchDualNotification(msg: NotificationMessage): Promise<boolean> {
    const pushOk = await this.pushClient.sendPush({
      userId: msg.userId,
      title: msg.title,
      body: msg.body,
    });
    this.recordNotificationLog(msg.sessionId, msg.userId, 'PUSH', msg.body, pushOk ? 'SENT' : 'FAILED');

    const smsOk = await this.smsClient.sendSms({
      phoneNumber: msg.phoneNumber,
      message: msg.body,
    });
    this.recordNotificationLog(msg.sessionId, msg.userId, 'SMS', msg.body, smsOk ? 'SENT' : 'FAILED');

    if (!smsOk) {
      this.retryQueue.enqueueFailedSms(msg);
    }
    return pushOk || smsOk;
  }

  cutoffChargingPower(portId: string): boolean {
    const port = this.store.findById<ChargingPort>('chargingPorts', portId);
    if (!port) return false;
    port.stopSafetySession();
    port.updateStatus(PortStatus.IDLE);
    this.store.save('chargingPorts', portId, port);
    return true;
  }

  notifyOperatorOverdue(sessionId: string, portId: string, overdueMin: number): void {
    WebSocketBroadcaster.broadcast('OPERATOR_CHARGING_OVERDUE', {
      sessionId,
      portId,
      overdueMin,
    });
  }

  updateSessionNotifyStatus(sessionId: string, notifyStatus: string): void {
    const rec = this.store.findById<StoredChargingScheduleRecord>('chargingSchedules', sessionId);
    if (rec) {
      rec.notifyStatus = notifyStatus;
      this.store.save('chargingSchedules', sessionId, rec);
    }
  }

  recordNotificationLog(
    sessionId: string,
    recipientId: string,
    channel: string,
    message: string,
    status: string,
  ): void {
    const logId = uuidv4();
    const log: NotificationLog = {
      logId,
      sessionId,
      recipientId,
      channel,
      message,
      status,
      retryCount: 0,
      createdAt: new Date().toISOString(),
    };
    this.store.save('notificationLogs', logId, log);
  }
}
