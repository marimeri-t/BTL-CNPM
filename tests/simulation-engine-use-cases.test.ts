import { describe, expect, it } from 'vitest';
import { DataStore } from '../backend/src/infrastructure/persistence/DataStore';
import { SimulationEngine } from '../backend/src/modules/m8_simulation/SimulationEngine';
import { ScenarioType } from '../backend/src/modules/m8_simulation/types';

const engine = new SimulationEngine(new DataStore());
const baseline = { hubs: [{ hubId: 'HUB_METRO', availableVehicles: 4, freeSlots: 4, freePorts: 2 }] };
const parameters = {
  hubId: 'HUB_METRO',
  demandMultiplier: 2.5,
  durationHours: 1,
  failedPortCount: 2,
};

describe('UC18 What-if scenario rules', () => {
  it('keeps baseline demand for port failures and only reduces charging capacity', () => {
    const metrics = engine.evaluateServiceCapacity(baseline, {
      ...parameters,
      scenarioType: ScenarioType.PORT_FAILURE,
    });

    expect(metrics.unmetDemandCount).toBe(0);
    expect(metrics.averageChargingWaitMinutes).toBe(0);
    expect(metrics.overloadRisk).toBe(true);
  });

  it('applies the multiplier to a demand surge', () => {
    const metrics = engine.evaluateServiceCapacity(baseline, {
      ...parameters,
      scenarioType: ScenarioType.DEMAND_SURGE,
    });

    expect(metrics.unmetDemandCount).toBe(6);
    expect(metrics.unmetDemandRate).toBe(0.6);
  });

  it('models a full parking hub by reducing slot capacity without inventing extra demand', () => {
    const metrics = engine.evaluateServiceCapacity(baseline, {
      ...parameters,
      scenarioType: ScenarioType.HUB_FULL_PARKING,
    });

    expect(metrics.unmetDemandCount).toBe(0);
    expect(metrics.parkingCongestionRate).toBe(1);
    expect(metrics.overloadRisk).toBe(true);
  });
});
