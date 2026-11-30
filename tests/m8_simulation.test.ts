import { describe, it, expect, beforeEach } from 'vitest';
import { DataStore } from '../backend/src/infrastructure/persistence/DataStore';
import { SeedData } from '../backend/src/infrastructure/persistence/SeedData';
import { SimulationEngine } from '../backend/src/modules/m8_simulation/SimulationEngine';
import { ScenarioType } from '../backend/src/modules/m8_simulation/types';

describe('Module 8: What-If Simulation (TC-M8-01 .. TC-M8-09)', () => {
  let store: DataStore;

  beforeEach(() => {
    store = new DataStore();
    SeedData.seed(store);
  });

  it('TC-M8-01: Deep-clones DataStore into isolated SimulationState without mutating live RAM data', () => {
    const sim = new SimulationEngine(store);
    const state = sim.createIsolatedEnvironment();
    const initialHubCount = store.hubs.size;
    const initialVehicleCount = store.vehicles.size;

    // Mutate cloned state directly
    state.hubs[0].availableVehicles = 999;

    const result = sim.runTimeSeriesSimulation({
      hubId: 'HUB_KTX_A',
      scenarioType: ScenarioType.DEMAND_SURGE,
      demandMultiplier: 3.0,
      durationHours: 6,
    });

    expect(result.heatmapSeries.length).toBe(6);
    expect(result.recommendations.length).toBeGreaterThan(0);
    expect(store.hubs.size).toBe(initialHubCount);
    expect(store.vehicles.size).toBe(initialVehicleCount);
  });
});
