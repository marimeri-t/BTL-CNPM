import { Hub, Location } from '../../shared_core/entities';
import { PriorityEngineService } from './PriorityEngineService';

export class AutoScheduleManager {
  private timer: NodeJS.Timeout | null = null;
  private enabled = false;

  constructor(private readonly priorityEngine: PriorityEngineService = new PriorityEngineService()) {}

  start(intervalMinutes = 15, hubId = 'HUB_KTX_A'): void {
    this.stop();
    this.enabled = true;
    this.timer = setInterval(() => {
      this.runPeriodicTask(hubId);
    }, intervalMinutes * 60 * 1000);
  }

  stop(): void {
    this.enabled = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  runPeriodicTask(hubId: string): void {
    const hub = new Hub(hubId, hubId, 20, 4, 2, true, new Location(10.8785, 106.8062));
    const { schedule } = this.priorityEngine.generateProposal(hub);
    this.priorityEngine.applyOfficialSchedule(schedule);
  }
}
