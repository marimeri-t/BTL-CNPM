import { v4 as uuidv4 } from 'uuid';
import { DataStore } from '../../infrastructure/persistence/DataStore';
import { ChargingPort, Hub, ParkingSlot, SharedVehicle } from '../../shared_core/entities';
import { PortStatus, SlotStatus } from '../../shared_core/enums';
import { RecommendationEngine } from './RecommendationEngine';
import {
  ScenarioParameters,
  ScenarioType,
  SimulationMetrics,
  SimulationResultDTO,
  SimulationState,
} from './types';

export class SimulationEngine {
  constructor(
    private readonly store: DataStore = DataStore.getInstance(),
    private readonly recommendationEngine: RecommendationEngine = new RecommendationEngine(),
  ) {}

  /**
   * Business Rule (TC-M8-01): Deep-clone current DataStore state into an isolated SimulationState
   * so What-If simulations never mutate live operational data in RAM.
   */
  createIsolatedEnvironment(): SimulationState {
    const hubsSnapshot = structuredClone(
      this.store.findAll<Hub>('hubs').map((h) => ({
        hubId: h.hubId,
        capacity: h.capacity,
        currentCount: h.currentCount,
      })),
    );
    const vehiclesSnapshot = structuredClone(
      this.store.findAll<SharedVehicle>('vehicles').map((v) => ({
        hubId: v.currentHub?.hubId ?? null,
        rentable: v.isRentable(20),
      })),
    );
    const slotsSnapshot = structuredClone(
      this.store.findAll<ParkingSlot>('parkingSlots').map((s) => ({
        hubId: s.hubId,
        available: s.status === SlotStatus.AVAILABLE,
      })),
    );
    const portsSnapshot = structuredClone(
      this.store.findAll<ChargingPort>('chargingPorts').map((p) => ({
        hubId: p.hubId,
        available: p.status === PortStatus.AVAILABLE,
      })),
    );

    return {
      hubs: hubsSnapshot.map((h) => ({
        hubId: h.hubId,
        availableVehicles: vehiclesSnapshot.filter((v) => v.hubId === h.hubId && v.rentable).length,
        freeSlots: slotsSnapshot.filter((s) => s.hubId === h.hubId && s.available).length,
        freePorts: portsSnapshot.filter((p) => p.hubId === h.hubId && p.available).length,
      })),
    };
  }

  evaluateServiceCapacity(state: SimulationState, params: ScenarioParameters): SimulationMetrics {
    const hub = state.hubs.find((h) => h.hubId === params.hubId) ?? state.hubs[0];
    const baseVehicles = hub ? Math.max(1, hub.availableVehicles) : 4;
    const simulatedDemand = Math.ceil(baseVehicles * params.demandMultiplier);
    const unmetDemandCount = Math.max(0, simulatedDemand - baseVehicles);
    const peakUtilization = Math.min(1, simulatedDemand / Math.max(1, baseVehicles + (hub?.freeSlots ?? 4)));

    return {
      hubId: params.hubId,
      peakUtilization: Math.round(peakUtilization * 100) / 100,
      unmetDemandCount,
      estimatedWaitMinutes: unmetDemandCount * 6,
      overloadRisk: peakUtilization >= 0.85 || params.scenarioType === ScenarioType.PORT_FAILURE,
    };
  }

  runTimeSeriesSimulation(params: ScenarioParameters): SimulationResultDTO {
    const state = this.createIsolatedEnvironment();
    const metrics = this.evaluateServiceCapacity(state, params);
    const recommendations = this.recommendationEngine.generateRecommendations(metrics);

    const heatmapSeries = Array.from({ length: params.durationHours }, (_, hour) => ({
      hour,
      utilization: Math.min(1, Math.round((metrics.peakUtilization * (0.6 + 0.4 * Math.sin(hour))) * 100) / 100),
    }));

    return {
      simulationId: uuidv4(),
      scenarioType: params.scenarioType,
      metrics,
      recommendations,
      heatmapSeries,
    };
  }
}
