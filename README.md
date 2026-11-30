# Smart E-Mobility Hub — VNU-HCM Electric Mobility Coordination System

Project skeleton for **Smart E-Mobility Hub** (CO3001 - Software Engineering, HCMUT - VNU-HCM), coordinating shared electric vehicles, personal EV charging ports, and smart parking slots across VNU-HCM Hubs.

## Architecture

- **`frontend/`**: React + TypeScript + Vite + Tailwind CSS SPA (Student UI & Operator Dashboard)
- **`backend/`**: Node.js + TypeScript + Express + WebSocket (`ws`) + **In-Memory RAM DataStore**
- **`hub-simulator/`**: Standalone IoT simulator for VNU-HCM Hubs (`HUB_KTX_A`, `HUB_KTX_B`, `HUB_METRO`)
- **`tests/`**: Unit & E2E integration test suite mapped to `TC-OV` & `TC-M1..NI`

## Lưu trữ dữ liệu (In-Memory RAM DataStore — Không dùng Database/SQL)

Dự án sử dụng **lưu trữ hoàn toàn trên RAM (In-Memory)** thông qua lớp Singleton [`DataStore`](backend/src/infrastructure/persistence/DataStore.ts), không phụ thuộc vào SQLite, SQL hay bất kỳ ORM nào:

1. **Cấu trúc lưu trữ**: Toàn bộ thực thể lõi (`User`, `Student`, `Operator`, `UserSession`, `Hub`, `SharedVehicle`, `ParkingSlot`, `ChargingPort`, `Reservation`, `Trip`, `ParkingTicket`, `ChargingSchedule`) và thực thể nghiệp vụ (`Alert`, `IncidentTicket`, `DispatchPlan`, `DispatchOrder`, `ChargingSession`, `NotificationLog`, `SmsRetryTask`, `SavedSimulationScenario`) được quản lý bằng các `Map<string, T>` tập trung trên RAM với các thao tác CRUD (`findById`, `findAll`, `save`, `update`, `delete`, `clear`).
2. **Khởi tạo dữ liệu mẫu tự động (`SeedData`)**: Mỗi khi Backend khởi động, [`SeedData.seed()`](backend/src/infrastructure/persistence/SeedData.ts) tự động nạp sẵn dữ liệu ĐHQG-HCM (4 Hub: *Hub KTX Khu A*, *Hub KTX Khu B*, *Hub ĐH Bách Khoa*, *Hub Ga Metro*; 7 xe điện với các mức pin khác nhau từ 15% đến 95%; tài khoản `ACTIVE`, `BLOCKED`, và `OPERATOR`).
3. **Reset dữ liệu nhanh khi demo**: Gọi `POST /api/dev/reset-data` để xóa sạch RAM và nạp lại trạng thái `SeedData` ban đầu ngay lập tức.
4. **An toàn đồng thời & Kiểm thử**:
   - **Lock / Mutex & Transaction Rollback (`withTransaction`)**: Khóa tài nguyên theo `resourceKey` (ví dụ `vehicle:VEH_001`, `slot:...`, `port:...`) và tự động rollback snapshot nếu có lỗi giữa chừng.
   - **Giả lập lỗi kết nối (`simulateConnectionError`)**: Bật `store.setSimulateConnectionError(true)` trong test để mô phỏng lỗi ghi và kiểm tra cơ chế rollback sạch sẽ (`TC-M3-07`).
   - **Cô lập What-If Simulation**: `SimulationEngine.createIsolatedEnvironment()` dùng `structuredClone` để deep-clone dữ liệu từ `DataStore` sang `SimulationState`, đảm bảo chạy mô phỏng không bao giờ làm thay đổi dữ liệu vận hành thật trên RAM.

> **Lưu ý**: Vì dữ liệu nằm trên RAM, toàn bộ thay đổi runtime sẽ được reset về trạng thái `SeedData` mỗi khi restart server Backend.

## Quick Start

```bash
# 1. Start Backend Server (REST + WebSocket + In-Memory Seed + Non-Interactive Schedulers)
cd backend && npm install && npm run dev

# 2. Start Hub Simulator (Telemetry stream + IoT Lock listener)
cd hub-simulator && npm install && npm run start

# 3. Start Frontend SPA (Student UI & Operator Dashboard)
cd frontend && npm install && npm run dev

# 4. Run Automated Test Suite
cd backend && npm test
```
