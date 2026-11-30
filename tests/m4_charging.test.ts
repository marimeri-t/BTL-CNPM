import { describe, it, expect, beforeEach } from 'vitest';
import { DataStore } from '../backend/src/infrastructure/persistence/DataStore';
import { SeedData } from '../backend/src/infrastructure/persistence/SeedData';
import { HubChargingService } from '../backend/src/modules/m4_charging_register/HubChargingService';
import { ScheduleStatus } from '../backend/src/shared_core/enums';

describe('Module 4: Personal EV Charging Registration (TC-M4-01 .. TC-M4-08)', () => {
  let store: DataStore;

  beforeEach(() => {
    store = new DataStore();
    SeedData.seed(store);
  });

  it('TC-M4-08: Validates battery range and prevents double-booking on same port', () => {
    const charging = new HubChargingService(store);
    expect(() => charging.calculateChargingDurationMinutes(80, 50, 'PORT_A1')).toThrow();

    const startTime = new Date(Date.now() + 120_000);
    const schedule = charging.registerChargingSchedule('usr-stu-1', 'PERSONAL_EV', 'HUB_KTX_A', 'PORT_A1', startTime, 30);
    expect(schedule.status).toBe(ScheduleStatus.CONFIRMED);

    expect(() =>
      charging.registerChargingSchedule('usr-stu-2', 'PERSONAL_EV_2', 'HUB_KTX_A', 'PORT_A1', startTime, 30),
    ).toThrow();
  });
});
