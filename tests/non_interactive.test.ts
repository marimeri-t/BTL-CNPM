import { describe, it, expect, beforeEach } from 'vitest';
import { DataStore } from '../backend/src/infrastructure/persistence/DataStore';
import { SeedData } from '../backend/src/infrastructure/persistence/SeedData';
import { SmsRetryQueueManager } from '../backend/src/modules/non_interactive/SmsRetryQueueManager';
import { IncidentService } from '../backend/src/modules/m6_dispatch_incident/IncidentService';
import { SmsGatewayClient } from '../backend/src/infrastructure/integration/SmsGatewayClient';

describe('Module 9: Non-Interactive Background Automation (TC-NI-01 .. TC-NI-06)', () => {
  let store: DataStore;

  beforeEach(() => {
    store = new DataStore();
    SeedData.seed(store);
  });

  it('TC-NI-04: Logs system incident after 3 failed SMS retry attempts', async () => {
    const failingSmsClient = {
      sendSms: async () => false,
    } as unknown as SmsGatewayClient;
    const incidentService = new IncidentService(store);
    const retryMgr = new SmsRetryQueueManager(failingSmsClient, incidentService, store);

    retryMgr.enqueueFailedSms({
      sessionId: 'sess-1',
      userId: 'usr-stu-1',
      phoneNumber: '0901234567',
      title: 'Test',
      body: 'Charging alert',
      portId: 'PORT_A1',
    });

    await retryMgr.processRetryQueue();
    await retryMgr.processRetryQueue();
    await retryMgr.processRetryQueue();

    expect(retryMgr.getQueueLength()).toBe(0);
    expect(incidentService.getIncidents().length).toBe(1);
  });
});
