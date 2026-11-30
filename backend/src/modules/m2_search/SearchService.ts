import { DataStore } from '../../infrastructure/persistence/DataStore';
import { Hub, Location } from '../../shared_core/entities';
import { HubMonitor } from './SearchHubMonitor';
import { HubRole, HubSearchResult, SearchFilter, SortCriteria } from './SearchModels';

export class SearchService {
  constructor(
    private readonly store: DataStore = DataStore.getInstance(),
    private readonly hubMonitor: HubMonitor = new HubMonitor(store),
  ) {}

  searchHubs(
    origin: Location,
    destination: Location,
    filters: SearchFilter = {},
    sortBy: SortCriteria = SortCriteria.DISTANCE,
  ): HubSearchResult[] {
    if (origin.latitude === destination.latitude && origin.longitude === destination.longitude) {
      throw new Error('Origin and destination locations cannot be identical');
    }

    const hubs = this.store.findAll<Hub>('hubs').filter((h) => h.isAvailable);
    const results: HubSearchResult[] = [];

    for (const rawHub of hubs) {
      const hub = this.hubMonitor.getHubDetail(rawHub.hubId);
      if (!hub) continue;

      const availableVehicles = hub.getAvailableVehicleCount();
      const freeSlots = hub.getFreeSlotCount();
      const freePorts = hub.getFreePortCount();

      if (filters.hasVehicle && availableVehicles <= 0) continue;
      if (filters.hasFreeSlot && freeSlots <= 0) continue;
      if (filters.hasFreePort && freePorts <= 0) continue;

      const distOrigin = hub.location.distanceTo(origin);
      const distDest = hub.location.distanceTo(destination);
      const role = distOrigin <= distDest ? HubRole.ORIGIN : HubRole.DESTINATION;

      results.push({
        hub,
        role,
        distanceKm: Math.round(distOrigin * 100) / 100,
        availableVehicles,
        freeSlots,
        freePorts,
      });
    }

    results.sort((a, b) => {
      switch (sortBy) {
        case SortCriteria.AVAILABLE_VEHICLES:
          return b.availableVehicles - a.availableVehicles;
        case SortCriteria.FREE_SLOTS:
          return b.freeSlots - a.freeSlots;
        case SortCriteria.FREE_PORTS:
          return b.freePorts - a.freePorts;
        case SortCriteria.DISTANCE:
        default:
          return a.distanceKm - b.distanceKm;
      }
    });

    return results;
  }
}
