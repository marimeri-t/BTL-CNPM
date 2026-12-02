import { DataStore } from '../../infrastructure/persistence/DataStore';
import { ChargingPort, Hub, ParkingSlot, SharedVehicle } from '../../shared_core/entities';
import { PortStatus, SlotStatus } from '../../shared_core/enums';

/**
 * Author : Nguyễn Hữu Tây - 2413095 
 * DTO mở rộng chứa thông tin cổng sạc kèm danh sách các dòng xe tương thích
 */
export interface ChargingPortDetail {
  port: ChargingPort;
  compatibleVehicleTypes: string[];
}

export class HubMonitor {
  constructor(private readonly store: DataStore = DataStore.getInstance()) {}

  /**
   * Kiểm tra trạng thái kết nối tới DataStore trước khi truy vấn.
   * Nếu hệ thống đang mô phỏng mất kết nối (simulateConnectionError = true),
   * ném ngoại lệ ngay lập tức để tránh trả về dữ liệu cũ chưa xác minh (TC-M2-08).
   */
  private ensureStoreConnected(): void {
    const anyStore = this.store as unknown as {
      isSimulatingConnectionError?: () => boolean;
      simulateConnectionError?: boolean;
    };
    if (
      (typeof anyStore.isSimulatingConnectionError === 'function' &&
        anyStore.isSimulatingConnectionError()) ||
      anyStore.simulateConnectionError === true
    ) {
      throw new Error('Tạm thời không thể truy xuất dữ liệu hệ thống, vui lòng thử lại sau');
    }
  }

  /**
   * Lấy thông tin chi tiết của 1 Hub và đồng bộ lại số lượng tài nguyên khả dụng.
   * Kiểm tra `!hub.isAvailable`: nếu Hub vừa ngừng hoạt động
   * thì trả về null để Controller báo lỗi không còn khả dụng (TC-M2-15).
   */
  getHubDetail(id: string): Hub | null {
    this.ensureStoreConnected();
    const hub = this.store.findById<Hub>('hubs', id);
    if (!hub || !hub.isAvailable) return null;

    const allVehiclesAtHub = this.store
      .findAll<SharedVehicle>('vehicles')
      .filter((v) => v.currentHub?.hubId === id);
    const rentableVehicles = this.listVehicles(id);
    const slots = this.listSlots(id);
    const ports = this.listPorts(id);

    // Cập nhật các bộ đếm tổng hợp cho Hub trước khi trả về
    hub.setCounts({
      availableVehicles: rentableVehicles.length,
      freeSlots: slots.filter((s) => s.status === SlotStatus.AVAILABLE).length,
      freePorts: ports.filter((p) => p.status === PortStatus.AVAILABLE).length,
      totalVehicles: allVehiclesAtHub.length,
    });
    return hub;
  }

  /**
   * Lấy danh sách xe ĐẠT CHUẨN CHO THUÊ tại Hub:
   * Trạng thái phải là AVAILABLE và dung lượng pin > 20% (TC-M2-02).
   */
  listVehicles(id: string): SharedVehicle[] {
    this.ensureStoreConnected();
    return this.store
      .findAll<SharedVehicle>('vehicles')
      .filter((v) => v.currentHub?.hubId === id && v.isRentable(20));
  }

  /**
   *  Lấy toàn bộ xe đang có mặt tại Hub (bao gồm xe đang sạc, đã đặt trước, bảo trì)
   *   để hiển thị đầy đủ trạng thái trên giao diện chi tiết Hub (UC05).
   */
  listAllVehiclesAtHub(id: string): SharedVehicle[] {
    this.ensureStoreConnected();
    return this.store
      .findAll<SharedVehicle>('vehicles')
      .filter((v) => v.currentHub?.hubId === id);
  }

  /**
   * Kiểm tra trạng thái tức thời của một phương tiện cụ thể khi sinh viên bấm chọn.
   * Ngăn chặn trường hợp xe còn trên danh sách cũ nhưng vừa bị người khác đặt .
   */
  getVehicleDetail(vehicleId: string): SharedVehicle {
    this.ensureStoreConnected();
    const vehicle = this.store.findById<SharedVehicle>('vehicles', vehicleId);
    if (!vehicle) {
      throw new Error('Không tìm thấy thông tin phương tiện');
    }
    if (!vehicle.isRentable(20)) {
      throw new Error('Phương tiện không còn khả dụng. Vui lòng làm mới danh sách để chọn xe khác');
    }
    return vehicle;
  }

  /**
   * Lấy danh sách tất cả vị trí đỗ (ParkingSlot) thuộc Hub.
   */
  listSlots(id: string): ParkingSlot[] {
    this.ensureStoreConnected();
    return this.store.findAll<ParkingSlot>('parkingSlots').filter((s) => s.hubId === id);
  }

  /**
   * Lấy danh sách tất cả cổng sạc (ChargingPort) thuộc Hub.
   */
  listPorts(id: string): ChargingPort[] {
    this.ensureStoreConnected();
    return this.store.findAll<ChargingPort>('chargingPorts').filter((p) => p.hubId === id);
  }

  /**
   * Lấy thông tin chi tiết 1 cổng sạc kèm danh sách các dòng xe tương thích
   * dựa trên chuẩn công suất cổng sạc (DC sạc nhanh vs AC tiêu chuẩn).
   */
  getPortDetail(portId: string): ChargingPortDetail {
    this.ensureStoreConnected();
    const port = this.store.findById<ChargingPort>('chargingPorts', portId);
    if (!port) {
      throw new Error('Không tìm thấy thông tin cổng sạc');
    }
    const isDC = port.portType.toUpperCase().includes('DC');
    const compatibleVehicleTypes = isDC
      ? ['VinFast Feliz S', 'Dat Bike Weaver++', 'Xe máy điện sạc nhanh DC']
      : ['e-Scooter X-Pro 2024', 'e-Bike CityCruiser', 'VinFast Evo 200 Lite', 'Xe đạp/xe máy điện chuẩn AC'];

    return {
      port,
      compatibleVehicleTypes,
    };
  }

  /**
   * Kiểm tra trạng thái mới nhất dữ liệu cảm biến của Hub trong ngưỡng thời gian cho phép (mặc định 60s).
   */
  isDataFresh(hub: Hub, maxAgeMs = 60_000): boolean {
    return Date.now() - hub.lastUpdated.getTime() <= maxAgeMs;
  }
}