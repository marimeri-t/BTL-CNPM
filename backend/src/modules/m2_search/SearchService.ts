import { DataStore } from '../../infrastructure/persistence/DataStore';
import { Hub, Location } from '../../shared_core/entities';
import { HubMonitor } from './SearchHubMonitor';
import { HubRole, HubSearchResult, SearchFilter, SortCriteria } from './SearchModels';

export class SearchService {
  constructor(
    private readonly store: DataStore = DataStore.getInstance(),
    private readonly hubMonitor: HubMonitor = new HubMonitor(store),
  ) {}

  /**
   * Tìm kiếm, lọc và sắp xếp các Hub phù hợp cho hành trình (UC04).
   */
  searchHubs(
    origin: Location,
    destination: Location,
    filters: SearchFilter = {},
    sortBy: SortCriteria = SortCriteria.DISTANCE,
  ): HubSearchResult[] {
    //Kiểm tra đầu vào null/undefined (UC04 - Ngoại lệ E2)
    if (!origin || !destination) {
      throw new Error('Thông tin điểm đi và điểm đến không hợp lệ');
    }

    // Chặn hành trình có điểm đi trùng tọa độ điểm đến (TC-M2-07)
    if (origin.latitude === destination.latitude && origin.longitude === destination.longitude) {
      throw new Error('Điểm đi và điểm đến không được trùng nhau');
    }

    // Kiểm tra trạng thái kết nối DataStore trước khi truy vấn (TC-M2-08)
    const anyStore = this.store as unknown as {
      isSimulatingConnectionError?: () => boolean;
      simulateConnectionError?: boolean;
    };
    if (
      (typeof anyStore.isSimulatingConnectionError === 'function' &&
        anyStore.isSimulatingConnectionError()) ||
      anyStore.simulateConnectionError === true
    ) {
      throw new Error('Tạm thời không thể tìm kiếm, vui lòng thử lại sau');
    }

    // Chỉ lấy các Hub đang mở cửa phục vụ (isAvailable === true)
    const hubs = this.store.findAll<Hub>('hubs').filter((h) => h.isAvailable);
    const results: HubSearchResult[] = [];

    for (const rawHub of hubs) {
      const hub = this.hubMonitor.getHubDetail(rawHub.hubId);
      if (!hub) continue;

      const availableVehicles = hub.getAvailableVehicleCount();
      const freeSlots = hub.getFreeSlotCount();
      const freePorts = hub.getFreePortCount();

      // Áp dụng bộ lọc kết hợp AND khi người dùng chọn đồng thời nhiều tiêu chí (TC-M2-05)
      if (filters.hasVehicle && availableVehicles <= 0) continue;
      if (filters.hasFreeSlot && freeSlots <= 0) continue;
      if (filters.hasFreePort && freePorts <= 0) continue;

      // Xác định vai trò Hub (gần điểm xuất phát hơn hay gần điểm đến hơn)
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

    // Sắp xếp kết quả: mặc định theo khoảng cách gần nhất (TC-M2-03), hoặc theo tiêu chí chọn (TC-M2-04)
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