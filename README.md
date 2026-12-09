# Smart E-Mobility Hub — VNU-HCM Electric Mobility Coordination System

Project skeleton for **Smart E-Mobility Hub** (CO3001 - Software Engineering, HCMUT - VNU-HCM), coordinating shared electric vehicles, personal EV charging ports, and smart parking slots across VNU-HCM Hubs.

## Architecture

- **`frontend/`**: React + TypeScript + Vite + Tailwind CSS SPA (Student UI & Operator Dashboard)
- **`backend/`**: Node.js + TypeScript + Express + WebSocket (`ws`) + SQLite-backed `DataStore`
- **`hub-simulator/`**: Standalone IoT simulator for VNU-HCM Hubs (`HUB_KTX_A`, `HUB_KTX_B`, `HUB_METRO`)
- **`tests/`**: Unit & E2E integration test suite mapped to `TC-OV` & `TC-M1..NI`

## Cấu trúc thư mục dự án (Project Structure)

Cấu trúc mã nguồn được tổ chức bám sát **Development/Implementation View** và phân tầng `Controller → Service → Shared Core / Infrastructure`:

```text
BTL-CNPM/
├── docker-compose.yml                         # Điều phối 3 container: backend (4000), hub-simulator (4100), frontend (80/443)
├── README.md                                  # Tài liệu tổng quan, cấu trúc thư mục và hướng dẫn chạy
├── smart_e_mobility_hub_agent_blueprint_readme.md
│
├── backend/                                   # Server API Gateway + Business Logic + SQLite persistence
│   ├── package.json
│   ├── tsconfig.json
│   ├── vitest.config.ts                       # Cấu hình Vitest trỏ tới thư mục ../tests/
│   └── src/
│       ├── index.ts                           # Entry point: HTTP server, WebSocket (/ws) & background schedulers
│       ├── app.ts                             # Khởi tạo Express app, SeedData, /api/health, /api/dev/reset-data & mount routes
│       │
│       ├── api/                               # Controller Layer (tiếp nhận REST API & điều phối xuống Service)
│       │   ├── AuthController.ts              # M1: Đăng ký, đăng nhập, SSO, đăng xuất
│       │   ├── SearchController.ts            # M2: Tra cứu Hub, xe, chỗ đỗ, cổng sạc
│       │   ├── ReservationControllers.ts      # M3: Đặt xe, nhận xe (QR/OTP), trả xe, đặt chỗ đỗ cá nhân
│       │   ├── ChargingScheduleController.ts  # M4: Đăng ký lịch sạc xe cá nhân
│       │   ├── MonitoringController.ts        # M5: Telemetry, giám sát mạng lưới Hub & cảnh báo
│       │   ├── DispatchAndIncidentControllers.ts # M6: Điều phối xe liên Hub & xử lý phiếu sự cố
│       │   ├── SmartChargingController.ts     # M7: Lập lịch sạc thông minh & chế độ tự động (Operator)
│       │   └── SimulationController.ts        # M8: Mô phỏng What-If, so sánh & áp dụng chiến lược
│       │
│       ├── modules/                           # Service Layer (logic nghiệp vụ từng phân hệ)
│       │   ├── m1_account/
│       │   │   ├── AuthService.ts             # Xác thực, đăng ký, kiểm tra SSO token
│       │   │   ├── SessionManager.ts          # Quản lý UserSession đang hoạt động
│       │   │   └── rbacMiddleware.ts          # Middleware kiểm tra token & phân quyền Student/Operator
│       │   ├── m2_search/
│       │   │   ├── SearchService.ts           # Tìm kiếm, lọc, sắp xếp Hub theo lộ trình
│       │   │   ├── SearchHubMonitor.ts        # Truy vấn chi tiết Hub, xe, chỗ đỗ, cổng sạc & độ tươi dữ liệu
│       │   │   └── SearchModels.ts            # SearchFilter, HubSearchResult, SortCriteria, HubRole
│       │   ├── m3_reservation/
│       │   │   ├── VehicleReservationService.ts # Giữ xe, giữ chỗ đỗ Hub trả, sinh QR/OTP, hết hạn 15 phút
│       │   │   ├── VehiclePickupService.ts    # Xác minh QR/OTP, vị trí GPS, mở khóa IoT & bắt đầu Trip
│       │   │   ├── HubParkingService.ts       # Kiểm tra GPS trả xe, khóa xe, kiểm tra sạc, khóa slot trống
│       │   │   ├── PersonalParkingService.ts  # Đặt, gia hạn, hủy chỗ đỗ xe cá nhân
│       │   │   └── UserService.ts             # Kiểm tra đơn đặt/chuyến đi đang active của sinh viên
│       │   ├── m4_charging_register/
│       │   │   └── HubChargingService.ts      # Tìm cổng sạc khả dụng & kiểm tra lịch trống theo giờ
│       │   ├── m5_monitoring/
│       │   │   ├── SensorGateway.ts           # Tiếp nhận SensorSnapshot từ Hub Simulator
│       │   │   ├── MonitoringHubMonitor.ts    # Cập nhật trạng thái thiết bị real-time & tổng quan mạng lưới
│       │   │   └── AlertService.ts            # Tạo, nâng cấp, giải tỏa cảnh báo ATTENTION / OVERLOAD
│       │   ├── m6_dispatch_incident/
│       │   │   ├── DispatchRuleEngine.ts      # Kiểm tra ngưỡng tối thiểu (<= 70% fleet) & sinh kế hoạch điều phối
│       │   │   ├── IncidentService.ts         # Quản lý phiếu sự cố, ngắt sạc an toàn, hủy/chuyển đơn ảnh hưởng
│       │   │   └── types.ts                   # DispatchPlan, DispatchOrder, IncidentTicket, TransportEvent...
│       │   ├── m7_smart_charging/
│       │   │   ├── PriorityEngineService.ts   # Tính điểm ưu tiên, sinh đề xuất, kiểm tra đủ cổng & xung đột
│       │   │   ├── AutoScheduleManager.ts     # Lập lịch sạc tự động định kỳ cho Hub
│       │   │   └── PriorityCriteria.ts        # Trọng số wBattery, wTime & kiểm tra hợp lệ (tổng = 1.0)
│       │   ├── m8_simulation/
│       │   │   ├── SimulationEngine.ts        # Deep-clone SimulationState (sandbox) & chạy mô phỏng chuỗi thời gian
│       │   │   ├── RecommendationEngine.ts    # Sinh khuyến nghị điều phối / lịch sạc / điều hướng từ metrics
│       │   │   └── types.ts                   # SimulationRequestDTO, SimulationMetrics, ScenarioParameters...
│       │   └── non_interactive/
│       │       ├── ChargingMonitorScheduler.ts # Quét định kỳ phiên sạc (còn 10p, đầy 100%, quá hạn 15p)
│       │       ├── ChargingAlertController.ts  # Điều phối luồng cảnh báo & ngắt dòng điện bảo vệ pin
│       │       ├── ChargingNotificationService.ts # Soạn & gửi thông báo đa kênh (Push + SMS), ghi NotificationLog
│       │       └── SmsRetryQueueManager.ts    # Hàng đợi thử lại SMS lỗi (tối đa 3 lần, mỗi 1 phút)
│       │
│       ├── shared_core/                       # Shared Core Model (thực thể & enum dùng chung toàn hệ thống)
│       │   ├── entities/
│       │   │   ├── index.ts
│       │   │   ├── User.ts                    # User (abstract), Student, Operator
│       │   │   ├── UserSession.ts             # Phiên làm việc & kiểm tra hết hạn
│       │   │   ├── Hub.ts                     # Nhà trạm Hub, ngưỡng xe tối thiểu, đếm tài nguyên rảnh
│       │   │   ├── Location.ts                # Tọa độ GPS & tính khoảng cách distanceTo()
│       │   │   ├── Vehicle.ts                 # Vehicle (abstract) & SharedVehicle
│       │   │   ├── ParkingSlot.ts             # Vị trí đỗ xe tại Hub
│       │   │   ├── ChargingPort.ts            # Cổng sạc (chuẩn kết nối, công suất, trạng thái)
│       │   │   ├── Reservation.ts             # Đơn đặt giữ xe dùng chung
│       │   │   ├── Trip.ts                    # Nhật ký chuyến đi
│       │   │   ├── ParkingTicket.ts           # Vé đặt chỗ đỗ xe cá nhân
│       │   │   └── ChargingSchedule.ts        # Lịch sạc / danh sách phân bổ sạc
│       │   └── enums/
│       │       └── index.ts                   # Role, UserStatus, VehicleStatus, SlotStatus, PortStatus...
│       │
│       └── infrastructure/                    # Persistence, External Adapters & Deployment Config
│           ├── persistence/
│           │   ├── DataStore.ts               # SQLite persistence with Map cache, lock/mutex, and transaction rollback
│           │   └── SeedData.ts                # Dữ liệu mẫu ĐHQG-HCM (4 Hub, 7 xe, cổng sạc, user mẫu)
│           ├── integration/
│           │   ├── index.ts
│           │   ├── WebSocketBroadcaster.ts    # Phát sự kiện real-time qua /ws tới Frontend
│           │   ├── IoTLockService.ts          # Gửi lệnh Lock/Unlock tới Hub Simulator
│           │   ├── GPSLocationService.ts      # Kiểm tra tọa độ người dùng; GPS telemetry xe chưa kết nối
│           │   ├── NotificationService.ts     # Thông báo đặt/hủy/quá hạn giữ chỗ
│           │   ├── PushNotificationClient.ts  # Adapter gửi Push Notification (giả lập ngoại lệ E1)
│           │   ├── SmsGatewayClient.ts        # Adapter gửi SMS Gateway (giả lập ngoại lệ E2)
│           │   ├── ExternalTransportClient.ts # Adapter đơn vị vận chuyển ngoài (M6)
│           │   └── SSOClient.ts               # Adapter cổng SSO ĐHQG-HCM (M1)
│           └── config/
│               ├── Dockerfile                 # Docker build cho Backend
│               └── nginx.conf                 # Nginx reverse proxy phục vụ Frontend & chuyển tiếp /api, /ws
│
├── frontend/                                  # React + TypeScript + Vite + Tailwind CSS SPA
│   ├── Dockerfile
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts                         # Dev server (:5173) + proxy /api & /ws -> localhost:4000
│   └── src/
│       ├── main.tsx                           # Mount React root
│       ├── index.css                          # Tailwind CSS entry
│       ├── App.tsx                            # PortalShell chuyển đổi Student UI / Operator Dashboard
│       ├── shared/                            # Thành phần dùng chung giữa các màn hình
│       │   ├── apiClient.ts                   # Fetch wrapper tự gắn Bearer token
│       │   ├── AuthContext.tsx                # Lưu trạng thái đăng nhập (token, userId, role)
│       │   ├── types.ts                       # TypeScript types phía client
│       │   └── useWebSocket.ts                # Hook kết nối /ws nhận cập nhật real-time
│       ├── student/                           # Giao diện Sinh viên (Student UI)
│       │   ├── auth-view/AuthView.tsx         # M1: Đăng nhập / Đăng ký / VNU-HCM SSO
│       │   ├── search-view/SearchView.tsx     # M2: Tra cứu Hub, xe, chỗ đỗ, cổng sạc
│       │   ├── reservation-view/ReservationView.tsx # M3: Đặt xe, nhận/trả xe, đặt chỗ cá nhân
│       │   ├── charging-register-view/ChargingRegisterView.tsx # M4: Đăng ký lịch sạc cá nhân
│       │   └── notification-view/NotificationView.tsx # Xem thông báo nhắc nhở sạc & đặt chỗ
│       └── operator/                          # Giao diện Vận hành (Operator Dashboard)
│           ├── monitoring-view/MonitoringView.tsx # M5: Tổng quan mạng lưới, chi tiết Hub, cảnh báo
│           ├── dispatch-incident-view/DispatchIncidentView.tsx # M6: Điều phối xe & xử lý sự cố
│           ├── smart-charging-view/SmartChargingView.tsx # M7: Lập lịch sạc thông minh & auto mode
│           └── simulation-view/SimulationView.tsx # M8: Chạy & so sánh kịch bản What-If
│
├── hub-simulator/                             # Dịch vụ giả lập cảm biến & khóa IoT tại trạm Hub (:4100)
│   ├── Dockerfile
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts                           # Khởi chạy IoT Lock Server & SensorSimulator loop
│       ├── SensorSimulator.ts                 # Phát SensorSnapshot định kỳ (POST /api/telemetry)
│       ├── iotLockServer.ts                   # API nhận lệnh Lock/Unlock từ Backend
│       └── models.ts                          # Device, DeviceType, SensorSnapshot
│
└── tests/                                     # Bộ kiểm thử tự động (Vitest)
    ├── overall.test.ts                        # TC-OV-01..10: E2E, RBAC, Session, Race condition, Timeout
    ├── m1_account.test.ts                     # TC-M1-01..12
    ├── m2_search.test.ts                      # TC-M2-01..16
    ├── m3_reservation.test.ts                 # TC-M3-01..21
    ├── m4_charging.test.ts                    # TC-M4-01..08
    ├── m5_monitoring.test.ts                  # TC-M5-01..10
    ├── m6_dispatch_incident.test.ts           # TC-M6-01..11
    ├── m7_smart_charging.test.ts              # TC-M7-01..07
    ├── m8_simulation.test.ts                  # TC-M8-01..09
    └── non_interactive.test.ts                # TC-NI-01..06
```

### Bản đồ phân công theo Module (để làm việc & kiểm thử đúng vị trí)

| Module | Backend Controller (`backend/src/api/`) | Backend Service (`backend/src/modules/`) | Frontend View (`frontend/src/`) | Test Suite (`tests/`) |
| :--- | :--- | :--- | :--- | :--- |
| **M1 – Tài khoản & Phiên** | `AuthController.ts` | `m1_account/*` | `student/auth-view/AuthView.tsx` | `m1_account.test.ts` |
| **M2 – Tra cứu Hub & Xe** | `SearchController.ts` | `m2_search/*` | `student/search-view/SearchView.tsx` | `m2_search.test.ts` |
| **M3 – Đặt chỗ & Sử dụng** | `ReservationControllers.ts` | `m3_reservation/*` | `student/reservation-view/ReservationView.tsx` | `m3_reservation.test.ts` |
| **M4 – Đăng ký sạc cá nhân** | `ChargingScheduleController.ts` | `m4_charging_register/*` | `student/charging-register-view/ChargingRegisterView.tsx` | `m4_charging.test.ts` |
| **M5 – Giám sát & Cảnh báo** | `MonitoringController.ts` | `m5_monitoring/*` | `operator/monitoring-view/MonitoringView.tsx` | `m5_monitoring.test.ts` |
| **M6 – Điều phối & Sự cố** | `DispatchAndIncidentControllers.ts` | `m6_dispatch_incident/*` | `operator/dispatch-incident-view/DispatchIncidentView.tsx` | `m6_dispatch_incident.test.ts` |
| **M7 – Sạc thông minh** | `SmartChargingController.ts` | `m7_smart_charging/*` | `operator/smart-charging-view/SmartChargingView.tsx` | `m7_smart_charging.test.ts` |
| **M8 – What-If Simulation** | `SimulationController.ts` | `m8_simulation/*` | `operator/simulation-view/SimulationView.tsx` | `m8_simulation.test.ts` |
| **Non-Interactive** | *(chạy ngầm qua scheduler)* | `non_interactive/*` | `student/notification-view/NotificationView.tsx` | `non_interactive.test.ts` |

> **Quy ước chung khi sửa code:**
> - Các thực thể dùng chung (`User`, `Hub`, `Vehicle`, `ParkingSlot`, `ChargingPort`, `Reservation`,...) chỉ định nghĩa tại `backend/src/shared_core/`, không khai báo trùng trong từng `modules/m*`.
> - Đọc/ghi dữ liệu đi qua `DataStore` (`backend/src/infrastructure/persistence/DataStore.ts`), không lưu state rời rạc khó reset khi test.
> - Sau khi chỉnh sửa một module, chạy kiểm tra bằng `cd backend && npm test` (hoặc chạy riêng file test của module đó, ví dụ `npx vitest run ../tests/m3_reservation.test.ts`).

## Lưu trữ dữ liệu (SQLite)

Backend yêu cầu **Node.js >=22.16.0** và dùng SQLite tích hợp qua `node:sqlite` trong lớp Singleton [`DataStore`](backend/src/infrastructure/persistence/DataStore.ts), không cần ORM hay package SQLite riêng.

1. **Lưu trữ bền vững**: Các collection được cache bằng `Map<string, T>` trong tiến trình và ghi vào bảng SQLite `datastore_entries`. Mặc định file DB là `backend/data/smart-e-mobility.sqlite` khi chạy lệnh từ thư mục `backend`; có thể đổi bằng biến môi trường `DATASTORE_DB_PATH`.
2. **Kiểm thử**: Khi `NODE_ENV=test`, `DataStore` mặc định dùng SQLite `:memory:` để cô lập test. Có test riêng dùng file tạm để kiểm tra dữ liệu, `Date` và entity references sau khi mở lại DB.
3. **Seed và reset**: [`SeedData.seed()`](backend/src/infrastructure/persistence/SeedData.ts) nạp dữ liệu mẫu ĐHQG-HCM khi DB chưa có dữ liệu. `POST /api/dev/reset-data` xóa dữ liệu đang lưu và nạp lại seed.
4. **Transaction**: `withTransaction` kết hợp SQLite transaction/savepoint với snapshot rollback cho các `Map`; `simulateConnectionError` tiếp tục cho phép kiểm thử lỗi ghi. What-If Simulation vẫn chạy trên bản sao tách biệt, không ghi thay đổi mô phỏng vào `DataStore`.

> **Tích hợp demo**: Nếu Hub Simulator hoặc IoT chưa chạy, thao tác khóa/mở khóa trả lỗi thay vì báo thành công giả. GPS vị trí phương tiện chưa được nối telemetry; thao tác nhận/trả xe yêu cầu trình duyệt cung cấp tọa độ người dùng.

## Quick Start

```bash
# 1. Start Backend Server (REST + WebSocket + SQLite + Non-Interactive Schedulers)
cd backend && npm install && npm run dev

# 2. Start Hub Simulator (Telemetry stream + IoT Lock listener)
cd hub-simulator && npm install && npm run start

# 3. Start Frontend SPA (Student UI & Operator Dashboard)
cd frontend && npm install && npm run dev

# 4. Run Automated Test Suite
cd backend && npm test
```
