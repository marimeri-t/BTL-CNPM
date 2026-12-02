import { describe, it, expect, beforeEach } from 'vitest';
import http from 'node:http';
import { DataStore } from '../backend/src/infrastructure/persistence/DataStore';
import { SeedData } from '../backend/src/infrastructure/persistence/SeedData';
import { SearchService } from '../backend/src/modules/m2_search/SearchService';
import { HubMonitor } from '../backend/src/modules/m2_search/SearchHubMonitor';
import { SortCriteria } from '../backend/src/modules/m2_search/SearchModels';
import { SearchController } from '../backend/src/api/SearchController';
import { SessionManager } from '../backend/src/modules/m1_account/SessionManager';
import {
  ChargingPort,
  Hub,
  Location,
  SharedVehicle,
  Student,
  User,
} from '../backend/src/shared_core/entities';
import { PortStatus, Role, UserStatus, VehicleStatus } from '../backend/src/shared_core/enums';

describe('Module 2: Hub, Vehicle & Charging Port Search (TC-M2-01 .. TC-M2-16)', () => {
  let store: DataStore;
  let monitor: HubMonitor;
  let search: SearchService;

  beforeEach(() => {
    // Khởi tạo DataStore sạch trên RAM và nạp dữ liệu mẫu trước mỗi test case
    store = new DataStore();
    SeedData.seed(store);
    monitor = new HubMonitor(store);
    search = new SearchService(store, monitor);
  });

  // =========================================================================
  // NHÓM 1: TÌM KIẾM, LỌC & SẮP XẾP HUB/XE (UC04: TC-M2-01 .. TC-M2-08)
  // =========================================================================

  it('TC-M2-01: Tìm kiếm phương tiện và Hub phù hợp cho hành trình thành công', () => {
    const origin = new Location(10.8785, 106.8062);
    const destination = new Location(10.8805, 106.8054);

    const results = search.searchHubs(origin, destination);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]).toHaveProperty('hub');
    expect(results[0]).toHaveProperty('role');
    expect(results[0]).toHaveProperty('distanceKm');
    expect(results[0]).toHaveProperty('availableVehicles');
    expect(results[0]).toHaveProperty('freeSlots');
    expect(results[0]).toHaveProperty('freePorts');
  });

  it('TC-M2-02: Loại bỏ phương tiện có pin <= 20% hoặc trạng thái khác AVAILABLE', () => {
    const ktxBVehicles = monitor.listVehicles('HUB_KTX_B');
    expect(ktxBVehicles.map((v) => v.vehicleId)).toEqual(['VEH_004']);
    expect(
      ktxBVehicles.every((v) => v.status === VehicleStatus.AVAILABLE && v.batteryLevel > 20),
    ).toBe(true);
  });

  it('TC-M2-03: Mặc định sắp xếp kết quả theo khoảng cách gần nhất tăng dần (DISTANCE)', () => {
    const origin = new Location(10.8785, 106.8062);
    const destination = new Location(10.8669, 106.8016);

    const results = search.searchHubs(origin, destination);
    expect(results.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < results.length; i++) {
      expect(results[i].distanceKm).toBeGreaterThanOrEqual(results[i - 1].distanceKm);
    }
  });

  it('TC-M2-04: Thay đổi tiêu chí sắp xếp (số xe, chỗ đỗ, cổng sạc) và quay lại mặc định', () => {
    const origin = new Location(10.8785, 106.8062);
    const destination = new Location(10.8669, 106.8016);

    const byVehicles = search.searchHubs(origin, destination, {}, SortCriteria.AVAILABLE_VEHICLES);
    for (let i = 1; i < byVehicles.length; i++) {
      expect(byVehicles[i].availableVehicles).toBeLessThanOrEqual(
        byVehicles[i - 1].availableVehicles,
      );
    }

    const bySlots = search.searchHubs(origin, destination, {}, SortCriteria.FREE_SLOTS);
    for (let i = 1; i < bySlots.length; i++) {
      expect(bySlots[i].freeSlots).toBeLessThanOrEqual(bySlots[i - 1].freeSlots);
    }

    const byPorts = search.searchHubs(origin, destination, {}, SortCriteria.FREE_PORTS);
    for (let i = 1; i < byPorts.length; i++) {
      expect(byPorts[i].freePorts).toBeLessThanOrEqual(byPorts[i - 1].freePorts);
    }

    const backToDistance = search.searchHubs(origin, destination, {}, SortCriteria.DISTANCE);
    for (let i = 1; i < backToDistance.length; i++) {
      expect(backToDistance[i].distanceKm).toBeGreaterThanOrEqual(
        backToDistance[i - 1].distanceKm,
      );
    }
  });

  it('TC-M2-05: Lọc kết quả đồng thời theo nhiều tiêu chí (AND logic)', () => {
    const origin = new Location(10.8785, 106.8062);
    const destination = new Location(10.8669, 106.8016);

    const filtered = search.searchHubs(origin, destination, {
      hasVehicle: true,
      hasFreeSlot: true,
      hasFreePort: true,
    });

    for (const item of filtered) {
      expect(item.availableVehicles).toBeGreaterThan(0);
      expect(item.freeSlots).toBeGreaterThan(0);
      expect(item.freePorts).toBeGreaterThan(0);
    }
  });

  it('TC-M2-06: Trả về danh sách rỗng khi không có Hub nào đáp ứng bộ lọc', () => {
    for (const v of store.findAll<SharedVehicle>('vehicles')) {
      v.updateStatus(VehicleStatus.MAINTENANCE);
    }

    const origin = new Location(10.8785, 106.8062);
    const destination = new Location(10.8669, 106.8016);
    const results = search.searchHubs(origin, destination, { hasVehicle: true });

    expect(results).toEqual([]);
  });

  it('TC-M2-07: Từ chối hành trình khi điểm đi trùng với điểm đến', () => {
    const loc = new Location(10.8785, 106.8062);
    expect(() => search.searchHubs(loc, loc)).toThrow();
  });

  it('TC-M2-08: Báo lỗi truy xuất dữ liệu khi DataStore mất kết nối, không trả dữ liệu cũ', () => {
    store.setSimulateConnectionError(true);
    const origin = new Location(10.8785, 106.8062);
    const destination = new Location(10.8669, 106.8016);

    expect(() => search.searchHubs(origin, destination)).toThrow();
    expect(() => monitor.getHubDetail('HUB_KTX_B')).toThrow();
  });

  // =========================================================================
  // NHÓM 2: XEM CHI TIẾT HUB, XE, CHỖ ĐỖ & CỔNG SẠC (UC05: TC-M2-09 .. TC-M2-16)
  // =========================================================================

  it('TC-M2-09 & TC-M2-10: Xem chính xác thông tin chi tiết phương tiện (mã xe, pin, phạm vi km)', () => {
    const vehicle = monitor.getVehicleDetail('VEH_004');
    expect(vehicle.vehicleId).toBe('VEH_004');
    expect(vehicle.batteryLevel).toBeGreaterThan(20);
    expect(vehicle.status).toBe(VehicleStatus.AVAILABLE);
    expect(vehicle.estimateRangeKm()).toBeGreaterThan(0);
  });

  it('TC-M2-11: Xem chi tiết thông tin Hub, số chỗ đỗ trống và danh sách cổng sạc', () => {
    const hub = monitor.getHubDetail('HUB_KTX_B');
    expect(hub).not.toBeNull();
    expect(hub?.hubId).toBe('HUB_KTX_B');

    const slots = monitor.listSlots('HUB_KTX_B');
    const ports = monitor.listPorts('HUB_KTX_B');
    expect(Array.isArray(slots)).toBe(true);
    expect(Array.isArray(ports)).toBe(true);
  });

  it('TC-M2-12: Hiển thị danh sách loại phương tiện tương thích với cổng sạc', () => {
    let ports = monitor.listPorts('HUB_KTX_B');
    // Fallback nếu SeedData chưa tạo sẵn cổng sạc cho HUB_KTX_B
    if (ports.length === 0) {
      const samplePort = new ChargingPort(
        'PORT_TEST_01',
        'AC-01',
        'HUB_KTX_B',
        'AC 7kW',
        7.0,
        PortStatus.AVAILABLE,
      );
      store.save('chargingPorts', samplePort.portId, samplePort);
      ports = monitor.listPorts('HUB_KTX_B');
    }

    const portDetail = monitor.getPortDetail(ports[0].portId);
    expect(portDetail.port.portId).toBe(ports[0].portId);
    expect(portDetail.compatibleVehicleTypes.length).toBeGreaterThan(0);
  });

  it('TC-M2-13: Tự động phản ánh trạng thái mới nhất khi tài nguyên thay đổi trên RAM', () => {
    expect(monitor.listVehicles('HUB_KTX_B').some((v) => v.vehicleId === 'VEH_004')).toBe(true);

    // Giả lập sinh viên khác vừa đặt giữ xe VEH_004
    const veh = store.findById<SharedVehicle>('vehicles', 'VEH_004')!;
    veh.updateState(VehicleStatus.RESERVED, veh.batteryLevel, new Date());

    expect(monitor.listVehicles('HUB_KTX_B').some((v) => v.vehicleId === 'VEH_004')).toBe(false);
    const hub = monitor.getHubDetail('HUB_KTX_B')!;
    expect(monitor.isDataFresh(hub)).toBe(true);
  });

  it('TC-M2-14: Báo lỗi khi chọn phải phương tiện vừa chuyển sang trạng thái không còn khả dụng', () => {
    const veh = store.findById<SharedVehicle>('vehicles', 'VEH_004')!;
    veh.updateStatus(VehicleStatus.RESERVED);

    expect(() => monitor.getVehicleDetail('VEH_004')).toThrow();
  });

  it('TC-M2-15: Báo không khả dụng khi chọn phải Hub vừa tạm ngừng hoạt động', () => {
    const hub = store.findById<Hub>('hubs', 'HUB_KTX_B')!;
    hub.isAvailable = false;

    expect(monitor.getHubDetail('HUB_KTX_B')).toBeNull();
  });

  it('TC-M2-16: Chặn truy cập API tra cứu khi chưa đăng nhập hoặc phiên không hợp lệ (HTTP 401)', async () => {
    // Dùng chung `store` với beforeEach để SessionManager đọc/ghi đúng kho RAM
    const sessionManager = new SessionManager(store);
    const controller = new SearchController(search, monitor, sessionManager);

    const server = http.createServer((req, res) => {
      let rawBody = '';
      req.on('data', (chunk) => (rawBody += chunk));
      req.on('end', () => {
        (req as unknown as Record<string, unknown>).body = rawBody ? JSON.parse(rawBody) : {};
        (res as unknown as Record<string, unknown>).status = (code: number) => {
          res.statusCode = code;
          return res;
        };
        (res as unknown as Record<string, unknown>).json = (payload: unknown) => {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(payload));
        };
        req.url = (req.url ?? '').replace(/^\/api\/search/, '') || '/';
        controller.router(req as never, res as never, () => {
          res.statusCode = 404;
          res.end();
        });
      });
    });

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const address = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${address.port}/api/search`;

    try {
      // 1. Gọi không có token -> phải trả về 401
      const unauthRes = await fetch(`${baseUrl}/hubs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: { latitude: 10.8785, longitude: 106.8062 },
          destination: { latitude: 10.8669, longitude: 106.8016 },
        }),
      });
      expect(unauthRes.status).toBe(401);

     // 2. Lấy đúng instance Student từ bảng 'users' (mỗi bản ghi có dạng { user, passwordHash } hoặc User trực tiếp)
      const rawUsers = store.findAll<unknown>('users');
      const users = rawUsers.map((entry) =>
        entry && typeof entry === 'object' && 'user' in entry
          ? (entry as { user: User }).user
          : (entry as User),
      );
      const student = users.find(
        (u) => u.getRole() === Role.STUDENT && u.getStatus() === UserStatus.ACTIVE,
      )!;
     
      const session = sessionManager.createSession(student);

      // 3. Gọi kèm Bearer token hợp lệ -> phải trả về 200
      const authRes = await fetch(`${baseUrl}/hubs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.getToken()}`,
        },
        body: JSON.stringify({
          origin: { latitude: 10.8785, longitude: 106.8062 },
          destination: { latitude: 10.8669, longitude: 106.8016 },
        }),
      });
      expect(authRes.status).toBe(200);
    } finally {
      server.close();
    }
  });
});