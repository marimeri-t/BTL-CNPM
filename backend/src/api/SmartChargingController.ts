import { Router, Request, Response } from 'express';
import { Role } from '../shared_core/enums';
import { requireAuth } from '../modules/m1_account/rbacMiddleware';
import { HubMonitor } from '../modules/m2_search/SearchHubMonitor';
import { PriorityEngineService } from '../modules/m7_smart_charging/PriorityEngineService';
import { AutoScheduleManager } from '../modules/m7_smart_charging/AutoScheduleManager';

export class SmartChargingController {
  public readonly router = Router();

  constructor(
    private readonly priorityEngine: PriorityEngineService = new PriorityEngineService(),
    private readonly autoManager: AutoScheduleManager = new AutoScheduleManager(priorityEngine),
    private readonly hubMonitor: HubMonitor = new HubMonitor(),
  ) {
    this.router.get('/proposal/:hubId', requireAuth([Role.OPERATOR]), this.handleLoadProposal.bind(this));
    this.router.post('/weights', requireAuth([Role.OPERATOR]), this.handleUpdateWeights.bind(this));
    this.router.post('/apply', requireAuth([Role.OPERATOR]), this.handleConfirmAndApply.bind(this));
    this.router.post('/auto-mode', requireAuth([Role.OPERATOR]), this.handleConfigureAutoMode.bind(this));
  }

  handleLoadProposal(req: Request, res: Response): void {
    const hub = this.hubMonitor.getHubDetail(String(req.params.hubId));
    if (!hub) {
      res.status(404).json({ success: false, message: 'Hub not found' });
      return;
    }
    const proposal = this.priorityEngine.generateProposal(hub);
    res.json({ success: true, data: proposal });
  }

  handleUpdateWeights(req: Request, res: Response): void {
    try {
      const { wBattery, wTime } = req.body;
      this.priorityEngine.updateWeights(Number(wBattery), Number(wTime));
      res.json({ success: true, data: this.priorityEngine.getCriteria() });
    } catch (err) {
      res.status(400).json({ success: false, message: (err as Error).message });
    }
  }

  handleConfirmAndApply(req: Request, res: Response): void {
    const { schedule } = req.body;
    const ok = this.priorityEngine.applyOfficialSchedule(schedule);
    res.json({ success: ok });
  }

  handleConfigureAutoMode(req: Request, res: Response): void {
    const { enabled, intervalMinutes, hubId } = req.body;
    if (enabled) {
      this.autoManager.start(Number(intervalMinutes ?? 15), hubId ?? 'HUB_KTX_A');
    } else {
      this.autoManager.stop();
    }
    res.json({ success: true, data: { enabled: this.autoManager.isEnabled() } });
  }
}
