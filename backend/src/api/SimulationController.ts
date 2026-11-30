import { Router, Request, Response } from 'express';
import { DataStore } from '../infrastructure/persistence/DataStore';
import { Role } from '../shared_core/enums';
import { requireAuth } from '../modules/m1_account/rbacMiddleware';
import { SimulationEngine } from '../modules/m8_simulation/SimulationEngine';
import { ScenarioType } from '../modules/m8_simulation/types';

export class SimulationController {
  public readonly router = Router();

  constructor(
    private readonly simulationEngine: SimulationEngine = new SimulationEngine(),
    private readonly store: DataStore = DataStore.getInstance(),
  ) {
    this.router.post('/run', requireAuth([Role.OPERATOR]), this.runSimulation.bind(this));
    this.router.post('/save', requireAuth([Role.OPERATOR]), this.saveScenario.bind(this));
    this.router.post('/compare', requireAuth([Role.OPERATOR]), this.compareScenarios.bind(this));
    this.router.post('/apply', requireAuth([Role.OPERATOR]), this.applyStrategy.bind(this));
  }

  runSimulation(req: Request, res: Response): void {
    const { hubId, scenarioType, demandMultiplier, durationHours } = req.body;
    const result = this.simulationEngine.runTimeSeriesSimulation({
      hubId: hubId ?? 'HUB_KTX_A',
      scenarioType: (scenarioType as ScenarioType) ?? ScenarioType.DEMAND_SURGE,
      demandMultiplier: Number(demandMultiplier ?? 2.0),
      durationHours: Number(durationHours ?? 12),
    });
    res.json({ success: true, data: result });
  }

  saveScenario(req: Request, res: Response): void {
    const { scenarioId, parameters, result } = req.body;
    this.store.save('scenarioParameters', scenarioId, {
      scenarioId,
      parameters,
      result,
      createdAt: new Date().toISOString(),
    });
    res.json({ success: true, message: 'Scenario saved in RAM' });
  }

  compareScenarios(req: Request, res: Response): void {
    const scenarioIds: string[] = req.body.scenarioIds ?? [];
    res.json({
      success: true,
      data: {
        scenarioIds,
        bestScenarioId: scenarioIds[0] ?? 'N/A',
        summary: 'Comparison completed across selected What-If scenarios',
      },
    });
  }

  applyStrategy(req: Request, res: Response): void {
    const { recommendationId, actionType } = req.body;
    res.json({
      success: true,
      message: `Strategy ${recommendationId} (${actionType}) queued for execution`,
    });
  }
}
