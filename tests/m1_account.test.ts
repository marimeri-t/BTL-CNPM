import { describe, it, expect, beforeEach } from 'vitest';
import { DataStore } from '../backend/src/infrastructure/persistence/DataStore';
import { SeedData } from '../backend/src/infrastructure/persistence/SeedData';
import { AuthService } from '../backend/src/modules/m1_account/AuthService';
import { Role } from '../backend/src/shared_core/enums';

describe('Module 1: Account & Session Management (TC-M1-01 .. TC-M1-12)', () => {
  let store: DataStore;
  let authService: AuthService;

  beforeEach(() => {
    store = new DataStore();
    SeedData.seed(store);
    authService = new AuthService(store);
  });

  it('TC-M1-01: Rejects registration with password < 6 characters', () => {
    expect(() =>
      authService.registerUser({
        fullName: 'Test User',
        email: 'short@hcmut.edu.vn',
        phoneNumber: '0911111111',
        password: '123',
        role: Role.STUDENT,
      }),
    ).toThrow();
  });

  it('TC-M1-09: Rejects seeded BLOCKED student login', () => {
    expect(() => authService.authenticate('blocked@hcmut.edu.vn', '123456')).toThrow(/BLOCKED/);
  });

  it('TC-M1-03: Supports VNU-HCM SSO login', async () => {
    const token = await authService.loginWithSSO('valid-sso-token');
    expect(token.token).toMatch(/^tok_/);
    expect(token.role).toBe(Role.STUDENT);
  });
});
