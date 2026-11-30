import { v4 as uuidv4 } from 'uuid';
import { ActionType, Recommendation, SimulationMetrics } from './types';

export class RecommendationEngine {
  generateRecommendations(metrics: SimulationMetrics): Recommendation[] {
    const recommendations: Recommendation[] = [];

    if (metrics.unmetDemandCount > 0) {
      recommendations.push({
        recommendationId: uuidv4(),
        actionType: ActionType.DISPATCH_VEHICLES,
        targetHubId: metrics.hubId,
        description: `Dispatch ${Math.max(2, metrics.unmetDemandCount)} vehicles to ${metrics.hubId} to absorb peak demand`,
        estimatedImpact: 'Reduces unmet demand by ~75%',
      });
    }

    if (metrics.overloadRisk) {
      recommendations.push({
        recommendationId: uuidv4(),
        actionType: ActionType.ADJUST_CHARGING_SCHEDULE,
        targetHubId: metrics.hubId,
        description: `Shift non-urgent charging schedules at ${metrics.hubId} to off-peak slots`,
        estimatedImpact: 'Lowers peak port utilization below 80%',
      });
      recommendations.push({
        recommendationId: uuidv4(),
        actionType: ActionType.REROUTE_USERS,
        targetHubId: metrics.hubId,
        description: `Reroute incoming students from ${metrics.hubId} to nearest Hub with free slots`,
        estimatedImpact: 'Prevents Hub parking overflow',
      });
    }

    return recommendations;
  }
}
