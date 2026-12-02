import { Router, Request, Response, NextFunction } from 'express';
import { Location } from '../shared_core/entities';
import { SearchService } from '../modules/m2_search/SearchService';
import { HubMonitor } from '../modules/m2_search/SearchHubMonitor';
import { SortCriteria } from '../modules/m2_search/SearchModels';
// [THAY ĐỔI 1 - Import]: Bổ sung SessionManager từ Module 1 để kiểm tra phiên đăng nhập
import { SessionManager } from '../modules/m1_account/SessionManager';

export class SearchController {
  public readonly router = Router();

  constructor(
    private readonly searchService: SearchService = new SearchService(),
    private readonly hubMonitor: HubMonitor = new HubMonitor(),
    // Nhận thêm sessionManager (dùng new SessionManager() thay vì .getInstance() để tránh lỗi compile)
    private readonly sessionManager: SessionManager = new SessionManager(),
  ) {
    // Chặn toàn bộ truy cập nếu chưa đăng nhập hoặc token hết hạn (TC-M2-16)
    this.router.use(this.requireAuth.bind(this));

    this.router.post('/hubs', this.searchHubs.bind(this));
    this.router.get('/hubs/:hubId', this.getHubDetail.bind(this));

    // Bổ sung 2 API kiểm tra chi tiết từng xe và cổng sạc thời gian thực (TC-M2-10, TC-M2-12, TC-M2-14)
    this.router.get('/vehicles/:vehicleId', this.getVehicleDetail.bind(this));
    this.router.get('/ports/:portId', this.getPortDetail.bind(this));
  }

  /**
   * Middleware kiểm tra Bearer Token và tính hợp lệ của UserSession trên RAM.
   * Trả về HTTP 401 nếu chưa đăng nhập hoặc phiên đã hết hạn (TC-M2-16).
   */
  private requireAuth(req: Request, res: Response, next: NextFunction): void {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    if (!token) {
      res.status(401).json({ success: false, message: 'Vui lòng đăng nhập để sử dụng chức năng tra cứu' });
      return;
    }
    const session = this.sessionManager.getSession(token);
    if (!session || !session.isValid()) {
      res.status(401).json({ success: false, message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn' });
      return;
    }
    next();
  }

  /**
   * POST /api/search/hubs
   * - Xóa tọa độ fallback mặc định (10.8785, 106.8062) của khung gốc; bắt buộc client gửi đúng tọa độ hợp lệ (TC-M2-07).
   * - Trả mã 503 nếu DataStore mất kết nối (TC-M2-08) và 400 nếu sai dữ liệu đầu vào.
   */
  searchHubs(req: Request, res: Response): void {
    try {
      const { origin, destination, filters, sortBy } = req.body ?? {};
      if (
        !origin ||
        !destination ||
        typeof origin.latitude !== 'number' ||
        typeof origin.longitude !== 'number' ||
        typeof destination.latitude !== 'number' ||
        typeof destination.longitude !== 'number'
      ) {
        res.status(400).json({ success: false, message: 'Vui lòng nhập đầy đủ điểm đi và điểm đến hợp lệ' });
        return;
      }

      const results = this.searchService.searchHubs(
        new Location(origin.latitude, origin.longitude),
        new Location(destination.latitude, destination.longitude),
        filters ?? {},
        (sortBy as SortCriteria) ?? SortCriteria.DISTANCE,
      );
      res.json({ success: true, data: results });
    } catch (err) {
      const message = (err as Error).message;
      const isConnectionErr = message.includes('Tạm thời không thể');
      res.status(isConnectionErr ? 503 : 400).json({ success: false, message });
    }
  }

  /**
   * GET /api/search/hubs/:hubId

   * - Bổ sung try/catch trả về 503 khi DataStore lỗi kết nối (TC-M2-08).
   * - Trả thêm `allVehicles` (hiển thị đủ trạng thái xe trên UI) và `isDataFresh` (kiểm tra độ tươi dữ liệu).
   */
  getHubDetail(req: Request, res: Response): void {
    try {
      const hubId = String(req.params.hubId);
      const hub = this.hubMonitor.getHubDetail(hubId);
      if (!hub) {
        res.status(404).json({
          success: false,
          message: 'Hub không còn khả dụng hoặc không tồn tại. Vui lòng cập nhật lại danh sách',
        });
        return;
      }
      res.json({
        success: true,
        data: {
          hub,
          vehicles: this.hubMonitor.listVehicles(hubId),
          allVehicles: this.hubMonitor.listAllVehiclesAtHub(hubId),
          slots: this.hubMonitor.listSlots(hubId),
          ports: this.hubMonitor.listPorts(hubId),
          isDataFresh: this.hubMonitor.isDataFresh(hub),
        },
      });
    } catch (err) {
      res.status(503).json({ success: false, message: (err as Error).message });
    }
  }

  /**
   * GET /api/search/vehicles/:vehicleId
   * Kiểm tra trạng thái mới nhất của 1 xe ngay khi sinh viên bấm chọn (TC-M2-10, TC-M2-14).
   * Nếu xe vừa bị đặt trước/đang dùng -> trả mã 409 Conflict để UI yêu cầu làm mới danh sách.
   */
  getVehicleDetail(req: Request, res: Response): void {
    try {
      const vehicleId = String(req.params.vehicleId);
      const vehicle = this.hubMonitor.getVehicleDetail(vehicleId);
      res.json({
        success: true,
        data: {
          vehicle,
          estimatedRangeKm: vehicle.estimateRangeKm(),
        },
      });
    } catch (err) {
      const message = (err as Error).message;
      const statusCode = message.includes('Tạm thời không thể') ? 503 : 409;
      res.status(statusCode).json({ success: false, message });
    }
  }

  /**
   * GET /api/search/ports/:portId
   * Trả về thông tin chi tiết cổng sạc kèm danh sách các loại xe tương thích (TC-M2-12).
   */
  getPortDetail(req: Request, res: Response): void {
    try {
      const portId = String(req.params.portId);
      const detail = this.hubMonitor.getPortDetail(portId);
      res.json({ success: true, data: detail });
    } catch (err) {
      res.status(404).json({ success: false, message: (err as Error).message });
    }
  }
}