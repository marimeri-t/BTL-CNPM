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

  it('UC01: Requires at least 6 characters for a new password', () => {
    const registration = {
      fullName: 'Test User',
      email: 'eight-char@hcmut.edu.vn',
      phoneNumber: '0911111112',
      password: 'Abc12',
      confirmPassword: 'Abc12',
      role: Role.STUDENT,
    };
    expect(authService.validateRegisterData(registration)).toBe(false);
    expect(authService.validateRegisterData({ ...registration, password: 'Abc123', confirmPassword: 'Abc123' })).toBe(true);
  });

  it('UC01: Rejects an email already registered, regardless of letter case', () => {
    const userCount = store.users.size;
    expect(() => authService.registerUser({
      fullName: 'Duplicate Student',
      email: ' Student@HCMUT.edu.vn ',
      phoneNumber: '0911111222',
      password: 'Abc12345',
      confirmPassword: 'Abc12345',
      role: Role.OPERATOR,
    })).toThrow(/Email này đã được sử dụng/);
    expect(store.users.size).toBe(userCount);
  });

  it('Operator account management blocks students and revokes existing sessions', () => {
    const student = authService.listManagedAccounts().find((account) => account.email === 'student@hcmut.edu.vn')!;
    const activeSession = authService.authenticate(student.email, '123456');
    const blocked = authService.setStudentBlocked(student.userId, true);

    expect(blocked.status).toBe('BLOCKED');
    expect(store.sessions.has(activeSession.token)).toBe(false);
    expect(() => authService.authenticate(student.email, '123456')).toThrow('T\u00e0i kho\u1ea3n c\u1ee7a b\u1ea1n t\u1ea1m th\u1eddi b\u1ecb kh\u00f3a. Vui l\u00f2ng li\u00ean h\u1ec7 Ng\u01b0\u1eddi v\u1eadn h\u00e0nh.');

    expect(() => authService.setStudentBlocked('usr-op-1', true)).toThrow('ONLY_STUDENT_ACCOUNTS');
    expect(authService.setStudentBlocked(student.userId, false).status).toBe('ACTIVE');
    expect(authService.authenticate(student.email, '123456').token).toMatch(/^tok_/);
  });

  it('TC-M1-09: Rejects seeded BLOCKED student login', () => {
    expect(() => authService.authenticate('blocked@hcmut.edu.vn', '123456')).toThrow('T\u00e0i kho\u1ea3n c\u1ee7a b\u1ea1n t\u1ea1m th\u1eddi b\u1ecb kh\u00f3a. Vui l\u00f2ng li\u00ean h\u1ec7 Ng\u01b0\u1eddi v\u1eadn h\u00e0nh.');
  });

  it('TC-M1-03: Supports VNU-HCM SSO login', async () => {
    const token = await authService.loginWithSSO('valid-sso-token');
    expect(token.token).toMatch(/^tok_/);
    expect(token.role).toBe(Role.STUDENT);
  });
});
