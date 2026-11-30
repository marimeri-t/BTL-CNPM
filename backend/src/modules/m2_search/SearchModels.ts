import { Hub } from '../../shared_core/entities';

export enum SortCriteria {
  DISTANCE = 'DISTANCE',
  AVAILABLE_VEHICLES = 'AVAILABLE_VEHICLES',
  FREE_SLOTS = 'FREE_SLOTS',
  FREE_PORTS = 'FREE_PORTS',
}

export enum HubRole {
  ORIGIN = 'ORIGIN',
  DESTINATION = 'DESTINATION',
}

export interface SearchFilter {
  hasVehicle?: boolean;
  hasFreeSlot?: boolean;
  hasFreePort?: boolean;
}

export interface HubSearchResult {
  hub: Hub;
  role: HubRole;
  distanceKm: number;
  availableVehicles: number;
  freeSlots: number;
  freePorts: number;
}
