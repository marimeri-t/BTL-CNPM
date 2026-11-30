import { describe, it, expect, beforeEach } from 'vitest';
import { DataStore } from '../backend/src/infrastructure/persistence/DataStore';
import { SeedData } from '../backend/src/infrastructure/persistence/SeedData';
import { SearchService } from '../backend/src/modules/m2_search/SearchService';
import { HubMonitor } from '../backend/src/modules/m2_search/SearchHubMonitor';
import { Location } from '../backend/src/shared_core/entities';

describe('Module 2: Hub, Vehicle & Charging Port Search (TC-M2-01 .. TC-M2-16)', () => {
  let store: DataStore;

  beforeEach(() => {
    store = new DataStore();
    SeedData.seed(store);
  });

  it('TC-M2-01: Rejects identical origin and destination', () => {
    const search = new SearchService(store, new HubMonitor(store));
    const loc = new Location(10.8785, 106.8062);
    expect(() => search.searchHubs(loc, loc)).toThrow();
  });

  it('TC-M2-02: Filters out vehicles with batteryLevel <= 20% or status != AVAILABLE', () => {
    const monitor = new HubMonitor(store);
    const ktxBVehicles = monitor.listVehicles('HUB_KTX_B');
    expect(ktxBVehicles.map((v) => v.vehicleId)).toEqual(['VEH_004']);
  });
});
