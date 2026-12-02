import { Router, Request, Response } from 'express';
import { DataStore } from '../infrastructure/persistence/DataStore';
import { Role } from '../shared_core/enums';
import { requireAuth } from '../modules/m1_account/rbacMiddleware';
import { SimulationEngine } from '../modules/m8_simulation/SimulationEngine';
import { ActionType, ScenarioType } from '../modules/m8_simulation/types';

export class SimulationController {
  public readonly router = Router();

  constructor(
    private readonly simulationEngine: SimulationEngine = new SimulationEngine(),
    private readonly store: DataStore = DataStore.getInstance(),
  ) {
    this.router.post('/run', requireAuth([Role.OPERATOR]), this.runSimulation.bind(this));
    this.router.post('/save', requireAuth([Role.OPERATOR]), this.saveScenario.bind(this));
    this.router.get('/saved', requireAuth([Role.OPERATOR]), this.getSavedScenarios.bind(this));
    this.router.post('/compare', requireAuth([Role.OPERATOR]), this.compareScenarios.bind(this));
    this.router.post('/apply', requireAuth([Role.OPERATOR]), this.applyStrategy.bind(this));
  }

  runSimulation(req: Request, res: Response): void {
    const {
      hubId = 'HUB_KTX_A',
      scenarioType = ScenarioType.DEMAND_SURGE,
      demandMultiplier = 2,
      durationHours = 12,
      failedPortCount = 1,
    } = req.body ?? {};
    const multiplier = Number(demandMultiplier);
    const duration = Number(durationHours);
    const failedPorts = Number(failedPortCount);

    if (!this.store.hubs.has(String(hubId))) {
      res.status(400).json({ success: false, message: 'Hub không tồn tại trong mạng lưới.' });
      return;
    }
    if (!Object.values(ScenarioType).includes(scenarioType as ScenarioType)) {
      res.status(400).json({ success: false, message: 'Loại kịch bản mô phỏng không hợp lệ.' });
      return;
    }
    const usesDemandMultiplier = scenarioType === ScenarioType.DEMAND_SURGE || scenarioType === ScenarioType.CHARGING_SURGE;
    if (usesDemandMultiplier && (!Number.isFinite(multiplier) || multiplier < 0.5 || multiplier > 5)) {
      res.status(400).json({ success: false, message: 'Mức nhu cầu phải từ 0,5 đến 5 lần.' });
      return;
    }
    if (!Number.isInteger(duration) || duration < 1 || duration > 24) {
      res.status(400).json({ success: false, message: 'Thời lượng mô phỏng phải từ 1 đến 24 giờ.' });
      return;
    }
    if (scenarioType === ScenarioType.PORT_FAILURE && (!Number.isInteger(failedPorts) || failedPorts < 1 || failedPorts > 10)) {
      res.status(400).json({ success: false, message: 'Số cổng sạc gặp lỗi phải từ 1 đến 10.' });
      return;
    }
    const result = this.simulationEngine.runTimeSeriesSimulation({
      hubId: String(hubId),
      scenarioType: scenarioType as ScenarioType,
      demandMultiplier: multiplier,
      durationHours: duration,
      failedPortCount: failedPorts,
    });
    res.json({ success: true, data: result });
  }

  saveScenario(req: Request, res: Response): void {
    const { scenarioId, parameters, result } = req.body ?? {};
    if (typeof scenarioId !== 'string' || !scenarioId.trim() || !parameters || !result) {
      res.status(400).json({ success: false, message: 'Cần có mã, cấu hình và kết quả kịch bản để lưu.' });
      return;
    }
    this.store.save('scenarioParameters', scenarioId, {
      scenarioId,
      parameters,
      result,
      createdAt: new Date().toISOString(),
    });
    res.json({ success: true, message: 'Scenario saved in RAM' });
  }

  getSavedScenarios(_req: Request, res: Response): void {
    const scenarios = this.store.findAll<{
      scenarioId: string;
      parameters: unknown;
      result: unknown;
      createdAt: string;
    }>('scenarioParameters').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ success: true, data: scenarios });
  }

  compareScenarios(req: Request, res: Response): void {
    const requestedIds: unknown = req.body?.scenarioIds;
    if (!Array.isArray(requestedIds) || requestedIds.length < 2 || requestedIds.some((id) => typeof id !== 'string')) {
      res.status(400).json({ success: false, message: 'Cần chọn ít nhất hai kịch bản đã lưu để so sánh.' });
      return;
    }
    const scenarioIds = [...new Set(requestedIds as string[])];
    const scenarios = scenarioIds.map((id) => this.store.scenarioParameters.get(id));
    if (scenarioIds.length < 2 || scenarios.some((scenario) => !scenario)) {
      res.status(404).json({ success: false, message: 'Không tìm thấy đủ các kịch bản đã lưu.' });
      return;
    }
    const scored = scenarios.map((scenario) => ({
      id: scenario!.scenarioId,
      utilization: Number((scenario!.result as { metrics?: { peakUtilization?: number } }).metrics?.peakUtilization ?? 1),
      unmet: Number((scenario!.result as { metrics?: { unmetDemandCount?: number } }).metrics?.unmetDemandCount ?? 0),
    }));
    scored.sort((a, b) => a.utilization + a.unmet * 0.1 - (b.utilization + b.unmet * 0.1));
    res.json({
      success: true,
      data: {
        scenarioIds,
        bestScenarioId: scored[0].id,
        summary: `Đã so sánh ${scenarioIds.length} kịch bản theo mức sử dụng tài nguyên và nhu cầu chưa đáp ứng.`,
      },
    });
  }

  applyStrategy(req: Request, res: Response): void {
    const { recommendationId, actionType } = req.body ?? {};
    if (typeof recommendationId !== 'string' || !recommendationId.trim() || !Object.values(ActionType).includes(actionType as ActionType)) {
      res.status(400).json({ success: false, message: 'Đề xuất điều phối không hợp lệ.' });
      return;
    }
    res.json({
      success: true,
      message: `Strategy ${recommendationId} (${actionType}) queued for execution`,
    });
  }
}
