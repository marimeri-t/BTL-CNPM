export enum ScenarioType {
  DEMAND_SURGE = 'DEMAND_SURGE',
  HUB_FULL_PARKING = 'HUB_FULL_PARKING',
  CHARGING_SURGE = 'CHARGING_SURGE',
  PORT_FAILURE = 'PORT_FAILURE',
}

export enum ActionType {
  DISPATCH_VEHICLES = 'DISPATCH_VEHICLES',
  ADJUST_CHARGING_SCHEDULE = 'ADJUST_CHARGING_SCHEDULE',
  REROUTE_USERS = 'REROUTE_USERS',
}

export interface ScenarioParameters {
  hubId: string;
  scenarioType: ScenarioType;
  demandMultiplier: number;
  durationHours: number;
  failedPortCount?: number;
}

export interface SimulationState {
  hubs: Array<{
    hubId: string;
    availableVehicles: number;
    freeSlots: number;
    freePorts: number;
  }>;
}

export interface SimulationMetrics {
  hubId: string;
  peakUtilization: number;
  unmetDemandCount: number;
  unmetDemandRate: number;
  parkingCongestionRate: number;
  chargingUtilization: number;
  averageChargingWaitMinutes: number;
  estimatedWaitMinutes: number;
  overloadRisk: boolean;
  overloadedHubCount: number;
}

export interface Recommendation {
  recommendationId: string;
  actionType: ActionType;
  targetHubId: string;
  description: string;
  estimatedImpact: string;
}

export interface SimulationResultDTO {
  simulationId: string;
  scenarioType: ScenarioType;
  metrics: SimulationMetrics;
  recommendations: Recommendation[];
  heatmapSeries: Array<{ hour: number; utilization: number }>;
}

export interface ComparisonResultDTO {
  scenarioIds: string[];
  bestScenarioId: string;
  summary: string;
}
