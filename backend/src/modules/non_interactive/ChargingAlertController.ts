import { ChargingNotificationService } from './ChargingNotificationService';

export class ChargingAlertController {
  constructor(
    private readonly notificationService: ChargingNotificationService = new ChargingNotificationService(),
  ) {}

  async handleNearingEndWarning(sessionId: string, remainingMin: number): Promise<void> {
    const session = this.notificationService.fetchSessionDetails(sessionId);
    if (!session) return;
    const contact = this.notificationService.fetchStudentContact(session.student_id);
    if (!contact) return;

    const msg = this.notificationService.buildMessage(
      sessionId,
      contact.user_id,
      contact.phone_number,
      'Charging Nearing End',
      `Your charging session on port ${session.port_id} ends in ${remainingMin} minutes.`,
      session.port_id,
    );
    await this.notificationService.dispatchDualNotification(msg);
    this.notificationService.updateSessionNotifyStatus(sessionId, 'REMINDER_SENT');
  }

  async handleBatteryFullEvent(sessionId: string, portId: string): Promise<void> {
    this.notificationService.cutoffChargingPower(portId);
    const session = this.notificationService.fetchSessionDetails(sessionId);
    if (!session) return;
    const contact = this.notificationService.fetchStudentContact(session.student_id);
    if (!contact) return;

    const msg = this.notificationService.buildMessage(
      sessionId,
      contact.user_id,
      contact.phone_number,
      'Battery 100% - Power Cutoff',
      `Your vehicle at port ${portId} reached 100%. Power has been safely cut off.`,
      portId,
    );
    await this.notificationService.dispatchDualNotification(msg);
    this.notificationService.updateSessionNotifyStatus(sessionId, 'FULL_CUTOFF_SENT');
  }

  async handleOverdueSessionEvent(sessionId: string, overdueMin: number): Promise<void> {
    const session = this.notificationService.fetchSessionDetails(sessionId);
    if (!session) return;
    const contact = this.notificationService.fetchStudentContact(session.student_id);
    if (contact) {
      const msg = this.notificationService.buildMessage(
        sessionId,
        contact.user_id,
        contact.phone_number,
        'Charging Port Overdue',
        `Your charging session at port ${session.port_id} is overdue by ${overdueMin} minutes. Please vacate the port.`,
        session.port_id,
      );
      await this.notificationService.dispatchDualNotification(msg);
    }
    this.notificationService.notifyOperatorOverdue(sessionId, session.port_id, overdueMin);
    this.notificationService.updateSessionNotifyStatus(sessionId, 'OVERDUE_ALERTED');
  }
}
