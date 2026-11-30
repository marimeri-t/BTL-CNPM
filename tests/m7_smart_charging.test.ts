import { describe, it, expect, beforeEach } from 'vitest';
import { DataStore } from '../backend/src/infrastructure/persistence/DataStore';
import { SeedData } from '../backend/src/infrastructure/persistence/SeedData';
import { PriorityEngineService } from '../backend/src/modules/m7_smart_charging/PriorityEngineService';
import { SharedVehicle } from '../backend/src/shared_core/entities';
import { VehicleStatus } from '../backend/src/shared_core/enums';

describe('Module 7: Smart Charging Scheduling (TC-M7-01 .. TC-M7-07)', () => {
  let store: DataStore;

  beforeEach(() => {
    store = new DataStore();
    SeedData.seed(store);
  });

  it('TC-M7-01: Enforces wBattery + wTime == 1.0 and ranks lower battery higher', () => {
    const engine = new PriorityEngineService(store);
    expect(() => engine.updateWeights(0.8, 0.5)).toThrow();

    const lowBat = new SharedVehicle('V1', 'V1', '59-1', 15, VehicleStatus.NEEDS_CHARGING);
    const highBat = new SharedVehicle('V2', 'V2', '59-2', 75, VehicleStatus.AVAILABLE);
    expect(engine.calculatePriorityScore(lowBat, 30)).toBeGreaterThan(engine.calculatePriorityScore(highBat, 30));
  });
});
