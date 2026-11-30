import { v4 as uuidv4 } from 'uuid';
import { Hub } from '../../shared_core/entities';
import { DispatchOrder, DispatchOrderStatus, DispatchPlan } from './types';

export class DispatchRuleEngine {
  /**
   * Business Rule: sum of minVehicleThreshold across all hubs must not exceed 70% of total fleet.
   */
  validateTotalThresholdRule(hubs: Hub[], totalFleetCount: number): boolean {
    if (totalFleetCount <= 0) return false;
    const sumThresholds = hubs.reduce((acc, h) => acc + h.minVehicleThreshold, 0);
    return sumThresholds <= Math.floor(totalFleetCount * 0.7);
  }

  detectDeficitHubs(hubs: Hub[]): Hub[] {
    return hubs.filter((h) => h.isBelowMinThreshold());
  }

  generateRebalancePlan(hubs: Hub[]): DispatchPlan {
    const deficitHubs = this.detectDeficitHubs(hubs);
    const surplusHubs = hubs.filter((h) => h.getSurplusCount() > 0);
    const orders: DispatchOrder[] = [];

    for (const deficit of deficitHubs) {
      let needed = deficit.getDeficitCount();
      for (const surplus of surplusHubs) {
        if (needed <= 0) break;
        const availableSurplus = surplus.getSurplusCount();
        if (availableSurplus <= 0) continue;

        const transferCount = Math.min(needed, availableSurplus);
        const vehicleIds = Array.from({ length: transferCount }, (_, idx) => `AUTO_${surplus.hubId}_${idx + 1}`);
        orders.push({
          orderId: uuidv4(),
          sourceHubId: surplus.hubId,
          targetHubId: deficit.hubId,
          vehicleIds,
          status: DispatchOrderStatus.DRAFT,
          createdAt: new Date().toISOString(),
        });
        needed -= transferCount;
      }
    }

    return {
      planId: uuidv4(),
      orders,
      createdAt: new Date().toISOString(),
    };
  }
}
