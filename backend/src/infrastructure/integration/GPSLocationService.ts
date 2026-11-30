import { Location } from '../../shared_core/entities';

export class GPSLocationService {
  /**
   * Verifies if a user or vehicle is within allowed proximity (default 0.2 km) of a target Hub.
   */
  verifyProximity(current: Location, target: Location, maxDistanceKm = 0.2): boolean {
    // TODO: Integrate real GPS telemetry feed for vehicle/user coordinates
    return current.distanceTo(target) <= maxDistanceKm;
  }

  async getVehicleLocation(vehicleId: string): Promise<Location> {
    // TODO: Fetch latest GPS coordinates from IoT telemetry cache
    void vehicleId;
    return new Location(10.8785, 106.8062);
  }
}
