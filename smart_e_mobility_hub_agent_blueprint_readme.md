# Smart E-Mobility Hub — VNU-HCM Electric Mobility Coordination System

> **🤖 AI AGENT INSTRUCTIONS (READ FIRST):**
> This `README.md` is the **authoritative architectural blueprint** for generating the complete project skeleton of **Smart E-Mobility Hub** (Course: Software Engineering - CO3001, HCMUT - VNU-HCM).
> When asked to scaffold/generate the skeleton:
> 1. Strictly follow the **Directory Structure**, **Class Names**, **Method Signatures**, **Enums**, and **Business Rules** defined below.
> 2. Generate clean, modular, runnable skeleton code with strongly typed interfaces, DTOs, database schemas, stubbed service methods (containing `TODO` comments with the exact business logic specified), and mock adapters for external services.
> 3. Ensure **Shared Core Models** are centralized and reused across all modules (`m1` to `m8` and `non_interactive`) without duplication.

---

## 1. System Overview & Architecture

**Smart E-Mobility Hub** coordinates shared electric vehicles, personal EV charging ports, and smart parking slots across multiple Hubs in the VNU-HCM Urban Area.

### 1.1 Deployment & Communication Channels
- **Frontend SPA (`frontend/`)**: Served via **Nginx** over HTTPS. Split into two role-based portals:
  - **Student UI (`src/student/`)**: Login/SSO, Hub & Vehicle Search, Shared Vehicle & Personal Parking Reservation (QR/OTP), Personal EV Charging Registration, Notifications.
  - **Operator Dashboard (`src/operator/`)**: Real-time Network Monitoring & Alerts, Vehicle Dispatch & Incident Management, Smart Charging Scheduling, What-If Simulation.
- **Application Server (`backend/src/`)**: Containerized backend exposing **REST API + WebSocket** (API Gateway) for real-time telemetry/alert updates.
- **Database (`SQLite`)**: Centralized relational storage (`Smart E-Mobility DB`).
- **Hub Simulator (`hub-simulator/`)**: Standalone simulator node mimicking physical Hub IoT hardware:
  - Sends periodic/event-driven telemetry via `HTTPS POST` (`SensorSnapshot`).
  - Exposes an IoT Lock Endpoint to receive `Lock/Unlock` commands from the backend.
- **External Services (Mocked via Integration Adapters)**:
  - **VNU-HCM SSO Portal** (`OAuth2 / SAML`)
  - **SMS Gateway & Push Notification Service** (`HTTPS`)
  - **External Transport Service** (`HTTPS` for inter-hub vehicle relocation)

### 1.2 Recommended Tech Stack for Scaffolding
*(Unless otherwise specified by the user, scaffold using the following stack)*:
- **Backend (`backend/`)**: TypeScript + Node.js (Express/Fastify + `ws` for WebSocket) OR Python (FastAPI + WebSockets) + SQLite (`better-sqlite3` / `SQLAlchemy`).
- **Frontend (`frontend/`)**: React + TypeScript + Vite + Tailwind CSS.
- **Hub Simulator (`hub-simulator/`)**: Standalone Node.js/TypeScript or Python worker script with HTTP client & local HTTP server for lock commands.
- **Infrastructure (`infrastructure/config/`)**: `Dockerfile`, `docker-compose.yml`, `nginx.conf`.

---

## 2. Repository Directory Structure

Generate the exact folder layout below:

```text
smart-e-mobility-hub/
├── README.md
├── docker-compose.yml
├── frontend/
│   ├── package.json
│   └── src/
│       ├── shared/                 # API client, WebSocket hook, Auth context, Shared types
│       ├── student/                # <<Student UI>>
│       │   ├── auth-view/          # Login, Register, VNU-HCM SSO
│       │   ├── search-view/        # Search Hubs, Vehicles, Slots, Charging Ports
│       │   ├── reservation-view/   # Reserve Vehicle/Parking, QR/OTP Display, Return Vehicle
│       │   ├── charging-register-view/ # Register Personal EV Charging + QR Check-in
│       │   └── notification-view/  # Real-time Alerts & Charging Reminders
│       └── operator/               # <<Operator Dashboard>>
│           ├── monitoring-view/    # NetworkOverviewView, HubDetailView, AlertNotificationView
│           ├── dispatch-incident-view/ # Rebalance Dispatch Plans & Incident Tickets
│           ├── smart-charging-view/# Priority Weights, Proposal Table, Auto-Schedule Toggle
│           └── simulation-view/    # What-If Scenario Config, Heatmap, Strategy Apply
├── hub-simulator/
│   ├── src/
│   │   ├── SensorSimulator.ts      # start(), stop(), tick() loop
│   │   ├── models.ts               # SensorSnapshot, Device, DeviceType
│   │   └── iotLockServer.ts        # HTTP Endpoint handling Lock/Unlock commands
├── backend/
│   └── src/
│       ├── shared_core/            # Shared Core Entities & Enums (Single Source of Truth)
│       │   ├── entities/
│       │   └── enums/
│       ├── api/                    # API Gateway - Controller Layer (REST + WebSocket)
│       ├── modules/                # Service Layer (Business Logic)
│       │   ├── m1_account/
│       │   ├── m2_search/
│       │   ├── m3_reservation/
│       │   ├── m4_charging_register/
│       │   ├── m5_monitoring/
│       │   ├── m6_dispatch_incident/
│       │   ├── m7_smart_charging/
│       │   ├── m8_simulation/
│       │   └── non_interactive/
│       └── infrastructure/
│           ├── persistence/        # DataStore (SQLite Repository & Migrations)
│           ├── integration/        # IoTLockService, GPSLocationService, NotificationService,
│           │                       # PushNotificationClient, SmsGatewayClient,
│           │                       # ExternalTransportClient, SSOClient
│           └── config/             # Dockerfile, nginx.conf
└── tests/                          # Unit & E2E Integration Tests (mapped to TC-OV & TC-M1..NI)
```

---

## 3. Shared Core Model (`backend/src/shared_core/`)

All modules import entities and enums from `shared_core/`.

### 3.1 Enumerations (`shared_core/enums/`)
- `Role`: `STUDENT`, `OPERATOR`
- `UserStatus`: `ACTIVE`, `INACTIVE`, `BLOCKED`
- `VehicleStatus`: `AVAILABLE`, `RESERVED`, `MOVING`, `MAINTENANCE`, `IN_USE`, `NEEDS_CHARGING`, `CHARGING`, `TRANSFERRING`, `OFFLINE`
- `SlotStatus`: `AVAILABLE`, `RESERVED`, `OCCUPIED`, `MAINTENANCE`
- `PortStatus`: `AVAILABLE`, `RESERVED`, `OCCUPIED`, `ACTIVE`, `IDLE`, `FAULTY`, `MAINTENANCE`, `OFFLINE`
- `ReservationStatus`: `PENDING`, `CONFIRMED`, `ACTIVE`, `COMPLETED`, `CANCELLED`, `EXPIRED`
- `ScheduleStatus`: `PENDING`, `PROPOSED`, `CONFIRMED`, `APPLIED`, `ACTIVE`, `COMPLETED`, `CONFLICT`, `INSUFFICIENT_PORT`, `CANCELLED`
- `AlertLevel`: `NORMAL`, `ATTENTION`, `OVERLOAD`
- `DeviceType`: `PARKING_SLOT`, `CHARGING_PORT`, `VEHICLE`

### 3.2 Core Entities (`shared_core/entities/`)
1. **`User` (Abstract)**:
   - Fields: `userId: String`, `fullName: String`, `email: String`, `phoneNumber: String`, `role: Role`, `status: UserStatus`
   - Methods: `getUserId()`, `getFullName()`, `getEmail()`, `getPhoneNumber()`, `getRole()`, `getStatus()`
2. **`Student` (extends `User`)**:
   - Fields: `studentId: String`
   - Methods: `getStudentId(): String`
3. **`Operator` (extends `User`)**:
   - Fields: `employeeId: String`
   - Methods: `getEmployeeId(): String`
4. **`UserSession`**:
   - Fields: `sessionId: String`, `userId: String`, `token: String`, `expiresAt: DateTime`
   - Methods: `isValid(): boolean`, `getSessionId(): String`, `getToken(): String`, `getUserId(): String`
5. **`Location`**:
   - Fields: `latitude: double`, `longitude: double`
   - Methods: `distanceTo(other: Location): double` (Haversine formula in km)
6. **`Hub`**:
   - Fields: `hubId: String`, `name: String`, `capacity: int`, `currentCount: int`, `minVehicleThreshold: int`, `isAvailable: boolean`, `location: Location`, `lastUpdated: DateTime`
   - Methods:
     - `getAvailableVehicleCount(): int`
     - `getFreeSlotCount(): int`
     - `getFreePortCount(): int`
     - `getVehicleUsageRate(): double` (`(totalVehicles - availableVehicles) / totalVehicles`)
     - `setMinVehicleThreshold(minCount: int): void`
     - `isBelowMinThreshold(): boolean`
     - `getDeficitCount(): int`, `getSurplusCount(): int`
     - `checkAvailableSlot(count: int): boolean`, `reserveSlots(count: int): void`, `releaseSlots(count: int): void`
     - `reserveCapacity(count: int): boolean`, `releaseCapacity(count: int): void`, `checkAvailability(): boolean`
7. **`Vehicle` (Abstract) & `SharedVehicle` (extends `Vehicle`)**:
   - Fields: `vehicleId: String`, `name: String`, `licensePlate: String`, `batteryLevel: double`, `status: VehicleStatus`, `currentHub: Hub`, `currentSlot: ParkingSlot`, `lastUpdated: DateTime`
   - Methods:
     - `isRentable(minBattery: int): boolean` (default `minBattery = 20`)
     - `estimateRangeKm(): double`
     - `updateState(status: String, batteryLevel: double, timestamp: DateTime): void`
     - `updateStatus(status: VehicleStatus): void`, `updateLocation(hub: Hub): void`, `checkBattery(): boolean`
8. **`ParkingSlot`**:
   - Fields: `slotId: String`, `hubId: String`, `status: SlotStatus`, `lastUpdated: DateTime`
   - Methods: `updateState(status: String, timestamp: DateTime): void`
9. **`ChargingPort`**:
   - Fields: `portId: String`, `portNumber: String`, `hubId: String`, `portType: String`, `powerOutput: float`, `status: PortStatus`, `lastUpdated: DateTime`
   - Methods: `isOccupied(): boolean`, `updateState(status: String, timestamp: DateTime): void`, `updateStatus(status: PortStatus): void`, `stopSafetySession(): void`
10. **`Reservation`**:
    - Fields: `reservationId: String`, `studentId: String`, `vehicleId: String`, `returnHubId: String`, `status: ReservationStatus`, `startTime: DateTime`, `expiryTime: DateTime`
    - Methods: `cancelAndReassign(): Vehicle`
11. **`Trip`**:
    - Fields: `tripId: String`, `studentId: String`, `vehicleId: String`, `startHubId: String`, `endHubId: String`, `startTime: DateTime`, `endTime: DateTime`
12. **`ParkingTicket`**:
    - Fields: `ticketId: String`, `studentId: String`, `slotId: String`, `startTime: DateTime`, `endTime: DateTime`, `qrCode: String`
13. **`ChargingSchedule`**:
    - Fields: `scheduleId: String`, `studentId: String`, `vehicleId: String`, `hubId: String`, `portId: String`, `startTime: DateTime`, `endTime: DateTime`, `status: ScheduleStatus`
    - Methods: `getScheduleId()`, `getStartTime()`, `getEndTime()`, `cancelSchedule(): void`

---

## 4. Detailed Module Specifications (Backend)

### Module 1: Account & Session Management (`m1_account`)
- **Controller (`api/AuthController`)**:
  - `register(dto: RegisterDTO): Response`
  - `login(dto: LoginDTO): AuthToken`
  - `logout(token: String): Response`
  - `loginWithSSO(ssoToken: String): AuthToken`
- **Services (`modules/m1_account/`)**:
  - `AuthService`: `registerUser(dto: RegisterDTO): User`, `validateRegisterData(dto: RegisterDTO): boolean`, `checkAccountExists(email: String, phoneNumber: String): boolean`, `authenticate(email: String, pass: String): AuthToken`, `validateSSOToken(ssoToken: String): SSOProfile`, `invalidateSession(token: String): void`
  - `SessionManager`: `createSession(user: User): UserSession`, `destroySession(token: String): void`, `destroyLocalSession(): void`, `getSession(token: String): UserSession`
- **DTOs**: `RegisterDTO`, `LoginDTO`, `AuthToken`, `SSOProfile`, `Response`.
- **Business Rules**: Reject `BLOCKED`/`INACTIVE` accounts; password >= 6 chars; RBAC middleware enforces `STUDENT` vs `OPERATOR` permissions (HTTP 403 on unauthorized access).

### Module 2: Hub, Vehicle & Charging Port Search (`m2_search`)
- **Services (`modules/m2_search/`)**:
  - `SearchService`: `searchHubs(origin: Location, destination: Location, filters: SearchFilter, sortBy: SortCriteria): List<HubSearchResult>`
  - `HubMonitor`: `getHubDetail(id: String): Hub`, `listVehicles(id: String): List<SharedVehicle>`, `listSlots(id: String): List<ParkingSlot>`, `listPorts(id: String): List<ChargingPort>`, `isDataFresh(maxAge: Duration): boolean`
- **Models & Enums**: `SearchFilter` (`hasVehicle`, `hasFreeSlot`, `hasFreePort`), `HubSearchResult`, `SortCriteria` (`DISTANCE`, `AVAILABLE_VEHICLES`, `FREE_SLOTS`, `FREE_PORTS`), `HubRole` (`ORIGIN`, `DESTINATION`).
- **Business Rules**: Reject identical `origin` and `destination`; filter out vehicles with `status != AVAILABLE` or `batteryLevel <= 20%`.

### Module 3: Vehicle Reservation, Usage & Personal Parking (`m3_reservation`)
- **Controllers (`api/`)**:
  - `SharedVehicleReservationController`: `searchVehicles(hubId: String, minBattery: double): List<Vehicle>`, `reserveSharedVehicle(studentId: String, vehicleId: String, returnHubId: String, returnTime: DateTime): ReservationDTO`, `cancelReservation(reservationId: String): Response`
  - `VehiclePickupController`: `requestPickupCodeDisplay(reservationId: String): PickupCodeDTO`, `processPickupValidation(pickupData: PickupVerificationDTO): PickupResultDTO`
  - `ReturnVehicleController`: `initiateVehicleReturn(vehicleId: String, hubId: String, parkingSlotId: String, chargingPortId: String): void`, `checkActive(vehicleId: String): boolean`, `requestVehicleLocation(vehicleId: String, hubId: String): boolean`, `requestVehicleLock(vehicleId: String, parkingSlotId: String): void`, `updateVehicleStatus(vehicleId: String, status: VehicleStatus): boolean`, `saveTripInfo(tripId: String): boolean`, `retrieveTripInfo(tripId: String): String`, `rejectVehicleReturn(reason: String): void`
  - `PersonalParkingReservationController`: `getAvailableParkingSlots(hubId: String, startTime: DateTime, endTime: DateTime): List<ParkingSlot>`, `reserveParkingSlot(studentId: String, slotId: String, startTime: DateTime, endTime: DateTime): ParkingTicketDTO`, `extendParkingReservation(ticketId: String, extraMinutes: int): ParkingTicketDTO`, `cancelPersonalParking(ticketId: String): Response`
- **Services (`modules/m3_reservation/`)**:
  - `VehicleReservationService`: `validateReservationConditions(studentId: String, vehicleId: String): boolean`, `createReservation(...)`, `generatePickupCode(reservationId: String): PickupCodeDTO`, `cancelReservation(reservationId: String, reason: String): boolean`
  - `VehiclePickupService`: `verifyPickupCodeAndLocation(reservationId: String, code: String, userLocation: Location): boolean`, `unlockVehicleAndStartTrip(reservationId: String): Trip`
  - `HubParkingService`: `checkVehicleLocation(vehicleId: String, hubId: String): boolean`, `lockVehicle(vehicleId: String, parkingSlotId: String): boolean`, `checkCharging(vehicleId: String, chargingPortId: String): boolean`, `findAndLockAvailableSlot(hubId: String, returnTime: DateTime): ParkingSlot`
  - `PersonalParkingService`: `reserveSlotForPersonalVehicle(...)`, `extendParkingTime(ticketId: String, extraMinutes: int): boolean`, `cancelPersonalParking(ticketId: String): boolean`
  - `UserService`: `hasActiveReservation(studentId: String): boolean`
- **Business Rules**:
  - **Concurrency Control**: Use DB transaction/row-level locking when reserving a vehicle or parking slot to prevent race conditions.
  - **15-Minute Timeout**: QR/OTP pickup code and parking check-in expire after **15 minutes** (`EXPIRED`), automatically releasing the vehicle and parking slot back to `AVAILABLE`.
  - **Return Flow**: Verify GPS proximity to `returnHubId` -> Engage physical IoT lock -> If charging cable connected, set vehicle status to `CHARGING`, else `AVAILABLE`.

### Module 4: Personal EV Charging Registration (`m4_charging_register`)
- **Controller (`api/ChargingScheduleController`)**:
  - `initiateScheduleRegistration(): void`, `checkLoginSession(): boolean`, `checkRegisteredVehicle(studentId: String): boolean`, `searchAvailablePorts(hubId: String, portType: String): List<ChargingPort>`, `calculateChargingTime(currentBattery: double, targetBattery: double, portId: String): Duration`, `processScheduleInfo(...)`, `confirmScheduleRegistration(): boolean`, `recheckPortAvailability(portId: String, startTime: DateTime): boolean`, `createChargingSchedule(...): ChargingSchedule`, `generateQRCode(scheduleId: String): String`, `handleError(message: String): void`
- **Service (`modules/m4_charging_register/HubChargingService`)**:
  - `findAvailablePorts(hubId: String, portType: String): List<ChargingPort>`
  - `checkPortAvailability(portId: String, startTime: DateTime): boolean`
- **Business Rules**: Validate `currentBattery < targetBattery` and `startTime >= now`; recheck port availability right before DB commit (`recheckPortAvailability`) to prevent double-booking.

### Module 5: Network Monitoring & Overload Alerts (`m5_monitoring`)
- **Controller (`api/MonitoringController`)**:
  - `handleRefreshOverview(sortByLevel: boolean): void`, `handleSelectHub(hubId: String): void`, `handleLoadHubDetails(hubId: String, tabType: String): void`, `handleFetchAlerts(): void`, `handleNewAlertDetected(alert: Alert): void`, `handleAcknowledgeAlert(alert: Alert): void`
- **Services (`modules/m5_monitoring/`)**:
  - `SensorGateway`: `onData(snapshot: SensorSnapshot): void` (REST endpoint `POST /api/telemetry`)
  - `HubMonitor`: `receiveSensorData(snapshot: SensorSnapshot): void`, `getNetworkOverview(sortByLevel: boolean): List<HubOverview>`, `getVehicles(hubId: String)`, `getParkingSlots(hubId: String)`, `getChargingPorts(hubId: String)`, `evaluateAlertLevel(rate: double): AlertLevel`, `runAlertCheck(): List<Alert>`
  - `AlertService`: `createOrUpdateAlert(hub: Hub, rate: double, level: AlertLevel): Alert`, `findOpenAlert(hub: Hub): Alert`, `getOpenAlertsSorted(): List<Alert>`, `resolveAlert(alert: Alert): void`, `notifyOperators(alert: Alert): void` (broadcasts via WebSocket)
- **Business Rules**:
  - `WARNING_THRESHOLD = 0.70` -> `AlertLevel.ATTENTION`
  - `OVERLOAD_THRESHOLD = 0.90` -> `AlertLevel.OVERLOAD` (triggers urgent Operator popup via WebSocket)
  - Auto-resolve open alert if usage rate drops back to `<= 0.70` (`NORMAL`).

### Module 6: Vehicle Dispatch & Incident Management (`m6_dispatch_incident`)
- **Controllers (`api/`)**:
  - `DispatchController`: `configureHubThresholds(configs: Map<String, Integer>): boolean`, `getDispatchPlan(): DispatchPlan`, `validatePlan(plan: DispatchPlan): boolean`, `confirmDispatch(plan: DispatchPlan): boolean`, `updateDestination(orderId: String, newHubId: String): boolean`, `confirmArrival(orderId: String, arrivedVehicleIds: List<String>): void`
  - `IncidentController`: `getIncidents(): List<IncidentTicket>`, `createIncident(deviceId: String, details: String): IncidentTicket`, `assignIncident(ticketId: String, staffId: String): boolean`
- **Services (`modules/m6_dispatch_incident/`)**:
  - `DispatchRuleEngine`: `validateTotalThresholdRule(hubs: List<Hub>, totalFleetCount: int): boolean` (sum of `minVehicleThreshold` across all hubs must not exceed `70%` of total fleet), `detectDeficitHubs(hubs: List<Hub>): List<Hub>`, `generateRebalancePlan(hubs: List<Hub>): DispatchPlan`
  - `ITransportService` (implemented by `ExternalTransportClient`): `sendDispatchOrder(order: DispatchOrder): boolean`, `requestEmergencySupport(vehicleId: String, location: String): void`
- **Domain Entities**: `DispatchPlan`, `DispatchOrder` (`DRAFT`, `CONFIRMED`, `IN_TRANSIT`, `PARTIALLY_ARRIVED`, `COMPLETED`, `CANCELLED`), `IncidentTicket` (`NEW`, `IN_PROGRESS`, `RESOLVED`), `ChargingSession`, `TransportEvent`.
- **Business Rules**: When an incident is created for a `Vehicle` or `ChargingPort`, set device to `MAINTENANCE`, safely stop any active charging session (`stopChargingSessionSafely`), and cancel/reassign affected active `Reservation` records (`cancelAndReassign()`).

### Module 7: Smart Charging Scheduling (`m7_smart_charging`)
- **Controller (`api/SmartChargingController`)**:
  - `handleLoadProposal(hubId: String): void`, `handleUpdateWeights(hubId: String, wBattery: double, wTime: double): void`, `handleRemoveProposalItem(scheduleId: String, vehicleId: String): void`, `handleConfirmAndApply(scheduleId: String): void`, `handleConfigureAutoMode(hubId: String, enabled: boolean, interval: int): void`
- **Services (`modules/m7_smart_charging/`)**:
  - `PriorityEngineService`: `calculatePriorityScore(vehicle: Vehicle, minutesToPickup: long): double`, `generateProposal(hub: Hub): ChargingSchedule`, `checkPortSufficiency(vehicles: List<Vehicle>, ports: List<ChargingPort>): boolean`, `validateConflicts(schedule: ChargingSchedule): List<String>`, `applyOfficialSchedule(schedule: ChargingSchedule): boolean`
  - `AutoScheduleManager`: `start(intervalMinutes: int): void`, `stop(): void`, `runPeriodicTask(hubId: String): void`
- **Data Objects**: `PriorityCriteria` (`DEFAULT_W_BATTERY = 0.60`, `DEFAULT_W_TIME = 0.40`, `bonusScore`; constraint: `wBattery + wTime == 1.0`), `ScheduleProposalItem` (`isOverlappingWith(other)`).

### Module 8: What-If Simulation (`m8_simulation`)
- **Controller (`api/SimulationController`)**:
  - `runSimulation(dto: SimulationRequestDTO): SimulationResultDTO`
  - `saveScenario(scenarioId: String): Response`
  - `compareScenarios(scenarioIds: List<String>): ComparisonResultDTO`
  - `applyStrategy(recommendationId: String): Response` (delegates to `DispatchController.confirmDispatch()` or `PriorityEngineService.applyOfficialSchedule()`)
  - `exportSimulationReport(simulationId: String): Byte[]`
- **Services (`modules/m8_simulation/`)**:
  - `SimulationEngine`: `createIsolatedEnvironment(): SimulationState` (in-memory sandbox snapshot so live DB is never mutated during simulation), `runTimeSeriesSimulation(params: ScenarioParameters): SimulationResultDTO`, `evaluateServiceCapacity(state: SimulationState): SimulationMetrics`
  - `RecommendationEngine`: `generateRecommendations(metrics: SimulationMetrics): List<Recommendation>`
- **Enums**:
  - `ScenarioType`: `DEMAND_SURGE`, `HUB_FULL_PARKING`, `CHARGING_SURGE`, `PORT_FAILURE`
  - `ActionType`: `DISPATCH_VEHICLES`, `ADJUST_CHARGING_SCHEDULE`, `REROUTE_USERS`

### Module 9: Non-Interactive Background Automation (`non_interactive`)
- **Trigger & Control (`modules/non_interactive/`)**:
  - `ChargingMonitorScheduler`: `startMonitoring()`, `stopMonitoring()`, `scanActiveChargingSessions()`, `onBatteryFullSignal(portId: String, batteryLevel: double)`
  - `ChargingAlertController`: `handleNearingEndWarning(sessionId: String, remainingMin: int)`, `handleBatteryFullEvent(sessionId: String, portId: String)`, `handleOverdueSessionEvent(sessionId: String, overdueMin: int)`
- **Service & Retry Queue**:
  - `ChargingNotificationService`: `fetchSessionDetails()`, `fetchStudentContact()`, `buildMessage()`, `dispatchDualNotification(msg: NotificationMessage): boolean`, `cutoffChargingPower(portId: String): boolean`, `notifyOperatorOverdue(...)`, `updateSessionNotifyStatus(...)`, `recordNotificationLog(...)`
  - `SmsRetryQueueManager`: `enqueueFailedSms(msg: NotificationMessage): void`, `processRetryQueue(): void` (runs every `1 min`, `MAX_RETRIES = 3`; if still failing after 3 retries, logs system incident for Operator via Module 6).
- **Automated Event Rules**:
  1. `NEARING_END_10M`: 10 minutes before scheduled end -> send Push + SMS reminder (`REMINDER_SENT`).
  2. `BATTERY_FULL_100`: Battery reaches 100% early -> auto-cutoff power (`cutoffChargingPower`) + send Push + SMS (`FULL_CUTOFF_SENT`).
  3. `OVERDUE_15M`: Port still occupied 15 minutes past end time -> send 2nd reminder to Student + raise alert for Operator (`OVERDUE_ALERTED`).
  4. **Fallback & Retry**: If Push fails, prioritize SMS. If SMS fails, push to `SmsRetryQueueManager` (max 3 attempts at 1-minute intervals).

---

## 5. Hub Simulator Specification (`hub-simulator/`)

Create a standalone runnable module simulating at least 3 VNU-HCM Hubs (e.g., `HUB_KTX_A` - KTX Khu A, `HUB_KTX_B` - KTX Khu B, `HUB_METRO` - Ga Metro Suối Tiên):
- **`SensorSimulator`**:
  - `start()`, `stop()`, `tick()` (runs every `intervalSeconds`, e.g., 5s).
  - Generates `SensorSnapshot` containing `timestamp` and `devices: List<Device>` (`VEHICLE`, `PARKING_SLOT`, `CHARGING_PORT` with realistic battery drain/charge progression).
  - Sends `POST /api/telemetry` to Backend `SensorGateway`.
- **IoT Lock Endpoint**:
  - Exposes `POST /api/iot/lock` and `POST /api/iot/unlock` accepting `{ vehicleId, parkingSlotId }` and updating local simulated device lock state.

---

## 6. Verification & Test Suite Mapping (`tests/`)

Scaffold integration/unit test files corresponding to the test plan:
- `tests/overall.test.*`: End-to-End flows (`TC-OV-01` to `TC-OV-10`: Student ride lifecycle, Operator rebalance, What-If apply, cross-module incident cancellation, RBAC 403 check, concurrency lock on double-booking, 15-min auto-expiration).
- `tests/m1_account.test.*` (`TC-M1-01`..`12`)
- `tests/m2_search.test.*` (`TC-M2-01`..`16`)
- `tests/m3_reservation.test.*` (`TC-M3-01`..`21`)
- `tests/m4_charging.test.*` (`TC-M4-01`..`08`)
- `tests/m5_monitoring.test.*` (`TC-M5-01`..`10`)
- `tests/m6_dispatch_incident.test.*` (`TC-M6-01`..`11`)
- `tests/m7_smart_charging.test.*` (`TC-M7-01`..`07`)
- `tests/m8_simulation.test.*` (`TC-M8-01`..`09`)
- `tests/non_interactive.test.*` (`TC-NI-01`..`06`)

---

## 7. Quick Start Commands (To be generated in package scripts)

```bash
# 1. Start Backend Server (REST + WebSocket + SQLite Seed + Non-Interactive Schedulers)
cd backend && npm install && npm run dev

# 2. Start Hub Simulator (Telemetry stream + IoT Lock listener)
cd hub-simulator && npm install && npm run start

# 3. Start Frontend SPA (Student UI & Operator Dashboard)
cd frontend && npm install && npm run dev

# 4. Run Automated Test Suite
cd backend && npm test
```