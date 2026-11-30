import { v4 as uuidv4 } from 'uuid';
import { DataStore, SmsRetryTask } from '../../infrastructure/persistence/DataStore';
import { SmsGatewayClient } from '../../infrastructure/integration/SmsGatewayClient';
import { DeviceType } from '../../shared_core/enums';
import { IncidentService } from '../m6_dispatch_incident/IncidentService';

export interface NotificationMessage {
  sessionId: string;
  userId: string;
  phoneNumber: string;
  title: string;
  body: string;
  portId?: string;
}

export class SmsRetryQueueManager {
  public static readonly MAX_RETRIES = 3;
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly smsClient: SmsGatewayClient = new SmsGatewayClient(),
    private readonly incidentService: IncidentService = new IncidentService(DataStore.getInstance()),
    private readonly store: DataStore = DataStore.getInstance(),
  ) {}

  enqueueFailedSms(msg: NotificationMessage): void {
    const taskId = uuidv4();
    const task: SmsRetryTask = {
      taskId,
      sessionId: msg.sessionId,
      userId: msg.userId,
      phoneNumber: msg.phoneNumber,
      title: msg.title,
      body: msg.body,
      portId: msg.portId,
      attempts: 0,
    };
    this.store.save('smsRetryTasks', taskId, task);
  }

  getQueueLength(): number {
    return this.store.smsRetryTasks.size;
  }

  startRetryWorker(intervalMs = 60_000): void {
    this.stopRetryWorker();
    this.timer = setInterval(() => {
      void this.processRetryQueue();
    }, intervalMs);
  }

  stopRetryWorker(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async processRetryQueue(): Promise<void> {
    const tasks = this.store.findAll<SmsRetryTask>('smsRetryTasks');
    for (const task of tasks) {
      task.attempts += 1;
      const ok = await this.smsClient.sendSms({
        phoneNumber: task.phoneNumber,
        message: task.body,
      });

      if (ok) {
        this.store.delete('smsRetryTasks', task.taskId);
      } else if (task.attempts >= SmsRetryQueueManager.MAX_RETRIES) {
        this.store.delete('smsRetryTasks', task.taskId);
        this.incidentService.createIncident(
          task.portId ?? task.sessionId,
          DeviceType.CHARGING_PORT,
          `SMS delivery failed after ${SmsRetryQueueManager.MAX_RETRIES} retries for session ${task.sessionId}`,
        );
      } else {
        this.store.save('smsRetryTasks', task.taskId, task);
      }
    }
  }
}
