import {
  ChargingPort,
  Hub,
  Location,
  Operator,
  ParkingSlot,
  SharedVehicle,
  Student,
} from '../../shared_core/entities';
import { PortStatus, Role, SlotStatus, UserStatus, VehicleStatus } from '../../shared_core/enums';
import { DataStore } from './DataStore';

export class SeedData {
  static seed(store: DataStore = DataStore.getInstance()): void {
    if (store.hubs.size > 0) {
      if (!store.hubs.has('HUB_KHTN')) {
        const hubKhtn = new Hub('HUB_KHTN', 'Hub ĐH KHTN', 25, 0, 2, true, new Location(10.8755, 106.7991));
        store.hubs.set(hubKhtn.hubId, hubKhtn);
        for (let i = 1; i <= 4; i++) {
          const slotId = `HUB_KHTN_SLOT_${i}`;
          if (!store.parkingSlots.has(slotId)) {
            store.parkingSlots.set(slotId, new ParkingSlot(slotId, hubKhtn.hubId, SlotStatus.AVAILABLE));
          }
        }
        if (!store.chargingPorts.has('PORT_KHTN1')) {
          store.chargingPorts.set('PORT_KHTN1', new ChargingPort('PORT_KHTN1', 'P-01', 'HUB_KHTN', 'TYPE_2', 7.4, PortStatus.AVAILABLE));
        }
        store.persistAll();
      }
      return;
    }

    // 1. Seed Users (2 ACTIVE Students, 1 BLOCKED Student for TC-M1-09, 1 ACTIVE Operator)
    const stu1 = new Student('usr-stu-1', 'Nguyen Van A', 'student@hcmut.edu.vn', '0901234567', '2210001', UserStatus.ACTIVE);
    const stu2 = new Student('usr-stu-2', 'Le Thi B', 'student2@hcmut.edu.vn', '0902222333', '2210002', UserStatus.ACTIVE);
    const stuBlocked = new Student('usr-stu-blocked', 'Pham Van Khoa', 'blocked@hcmut.edu.vn', '0909999888', '2210999', UserStatus.BLOCKED);
    const op1 = new Operator('usr-op-1', 'Tran Thi Operator', 'operator@vnu.edu.vn', '0909876543', 'EMP-001', UserStatus.ACTIVE);

    store.users.set(stu1.getUserId(), { user: stu1, passwordHash: '123456', role: Role.STUDENT, status: UserStatus.ACTIVE });
    store.users.set(stu2.getUserId(), { user: stu2, passwordHash: '123456', role: Role.STUDENT, status: UserStatus.ACTIVE });
    store.users.set(stuBlocked.getUserId(), { user: stuBlocked, passwordHash: '123456', role: Role.STUDENT, status: UserStatus.BLOCKED });
    store.users.set(op1.getUserId(), { user: op1, passwordHash: '123456', role: Role.OPERATOR, status: UserStatus.ACTIVE });

    // 2. Seed VNU-HCM Hubs
    const hubKtxA = new Hub('HUB_KTX_A', 'Hub KTX Khu A', 20, 4, 2, true, new Location(10.8785, 106.8062));
    const hubKtxB = new Hub('HUB_KTX_B', 'Hub KTX Khu B', 25, 4, 2, true, new Location(10.8824, 106.7825));
    const hubKhtn = new Hub('HUB_KHTN', 'Hub ĐH KHTN', 25, 0, 2, true, new Location(10.8755, 106.7991));
    const hubBk = new Hub('HUB_BK', 'Hub ĐH Bách Khoa', 20, 3, 2, true, new Location(10.8803, 106.8054));
    const hubMetro = new Hub('HUB_METRO', 'Hub Ga Metro', 15, 2, 2, true, new Location(10.8669, 106.8016));

    for (const hub of [hubKtxA, hubKtxB, hubKhtn, hubBk, hubMetro]) {
      store.hubs.set(hub.hubId, hub);
      for (let i = 1; i <= 4; i++) {
        const slotId = `${hub.hubId}_SLOT_${i}`;
        store.parkingSlots.set(slotId, new ParkingSlot(slotId, hub.hubId, SlotStatus.AVAILABLE));
      }
    }

    // 3. Seed Charging Ports
    const ports = [
      new ChargingPort('PORT_A1', 'P-01', 'HUB_KTX_A', 'TYPE_2', 7.4, PortStatus.AVAILABLE),
      new ChargingPort('PORT_A2', 'P-02', 'HUB_KTX_A', 'FAST_DC', 22.0, PortStatus.AVAILABLE),
      new ChargingPort('PORT_B1', 'P-01', 'HUB_KTX_B', 'TYPE_2', 7.4, PortStatus.AVAILABLE),
      new ChargingPort('PORT_KHTN1', 'P-01', 'HUB_KHTN', 'TYPE_2', 7.4, PortStatus.AVAILABLE),
      new ChargingPort('PORT_BK1', 'P-01', 'HUB_BK', 'FAST_DC', 22.0, PortStatus.AVAILABLE),
      new ChargingPort('PORT_M1', 'P-01', 'HUB_METRO', 'FAST_DC', 22.0, PortStatus.AVAILABLE),
    ];
    for (const port of ports) {
      store.chargingPorts.set(port.portId, port);
    }

    // 4. Seed Shared Vehicles (including >80% battery & <20% battery for TC-M3-06)
    const vehicles = [
      new SharedVehicle('VEH_001', 'VinFast Evo200 #1', '59-MD1-001', 88, VehicleStatus.AVAILABLE, hubKtxA, store.parkingSlots.get('HUB_KTX_A_SLOT_1') ?? null),
      new SharedVehicle('VEH_002', 'VinFast Evo200 #2', '59-MD1-002', 65, VehicleStatus.AVAILABLE, hubKtxA, store.parkingSlots.get('HUB_KTX_A_SLOT_2') ?? null),
      new SharedVehicle('VEH_003', 'VinFast Klara S #3', '59-MD1-003', 15, VehicleStatus.NEEDS_CHARGING, hubKtxB, store.parkingSlots.get('HUB_KTX_B_SLOT_1') ?? null),
      new SharedVehicle('VEH_004', 'Dat Bike Weaver #4', '59-MD1-004', 92, VehicleStatus.AVAILABLE, hubKtxB, store.parkingSlots.get('HUB_KTX_B_SLOT_2') ?? null),
      new SharedVehicle('VEH_005', 'VinFast Evo200 #5', '59-MD1-005', 84, VehicleStatus.AVAILABLE, hubMetro, store.parkingSlots.get('HUB_METRO_SLOT_1') ?? null),
      new SharedVehicle('VEH_006', 'VinFast Feliz S #6', '59-MD1-006', 18, VehicleStatus.AVAILABLE, hubBk, store.parkingSlots.get('HUB_BK_SLOT_1') ?? null),
      new SharedVehicle('VEH_007', 'Dat Bike Quantum #7', '59-MD1-007', 95, VehicleStatus.AVAILABLE, hubBk, store.parkingSlots.get('HUB_BK_SLOT_2') ?? null),
    ];
    for (const v of vehicles) {
      store.vehicles.set(v.vehicleId, v);
    }

    store.persistAll();
  }

  static resetAndSeed(store: DataStore = DataStore.getInstance()): void {
    store.clear();
    SeedData.seed(store);
  }
}
