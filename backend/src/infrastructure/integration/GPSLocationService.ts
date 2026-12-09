import { Location } from '../../shared_core/entities';

export class GPSLocationService {
  /**
   * Verifies if a user or vehicle is within allowed proximity (default 0.2 km) of a target Hub.
   */
  verifyProximity(current: Location, target: Location, maxDistanceKm = 0.2): boolean {
    if (
      !Number.isFinite(current.latitude) ||
      !Number.isFinite(current.longitude) ||
      !Number.isFinite(target.latitude) ||
      !Number.isFinite(target.longitude) ||
      Math.abs(current.latitude) > 90 ||
      Math.abs(target.latitude) > 90 ||
      Math.abs(current.longitude) > 180 ||
      Math.abs(target.longitude) > 180
    ) {
      return false;
    }
    return current.distanceTo(target) <= maxDistanceKm;
  }

  async getVehicleLocation(vehicleId: string): Promise<Location> {
    void vehicleId;
    throw new Error('Dữ liệu GPS phương tiện chưa được kết nối.');
  }
}
