import { describe, it, expect } from 'vitest';
import { DispatchRuleEngine } from '../backend/src/modules/m6_dispatch_incident/DispatchRuleEngine';
import { Hub, Location } from '../backend/src/shared_core/entities';

describe('Module 6: Vehicle Dispatch & Incident Management (TC-M6-01 .. TC-M6-11)', () => {
  it('TC-M6-01: Validates 70% total threshold rule and generates rebalance plan', () => {
    const engine = new DispatchRuleEngine();
    const h1 = new Hub('HUB_KTX_A', 'KTX A', 20, 4, 5, true, new Location(10.87, 106.80));
    h1.setCounts({ availableVehicles: 1 }); // deficit = 4
    const h2 = new Hub('HUB_KTX_B', 'KTX B', 20, 8, 2, true, new Location(10.88, 106.78));
    h2.setCounts({ availableVehicles: 6 }); // surplus = 4

    expect(engine.validateTotalThresholdRule([h1, h2], 10)).toBe(true); // 5 + 2 = 7 <= 7
    expect(engine.validateTotalThresholdRule([h1, h2], 9)).toBe(false); // 7 > floor(6.3)

    const plan = engine.generateRebalancePlan([h1, h2]);
    expect(plan.orders.length).toBe(1);
    expect(plan.orders[0].sourceHubId).toBe('HUB_KTX_B');
    expect(plan.orders[0].targetHubId).toBe('HUB_KTX_A');
  });
});
