import { v4 as uuidv4 } from 'uuid';
import { DataStore } from '../../infrastructure/persistence/DataStore';
import { SSOClient } from '../../infrastructure/integration/SSOClient';
import { Student, Operator, User } from '../../shared_core/entities';
import { Role, UserStatus } from '../../shared_core/enums';
import { SessionManager } from './SessionManager';

export interface RegisterDTO {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  confirmPassword: string;
  role?: Role;
  studentId?: string;
  employeeId?: string;
}

export interface ManagedAccount {
  userId: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  role: Role;
  status: UserStatus;
}

export interface LoginDTO {
  email: string;
  password: string;
}

export interface AuthToken {
  token: string;
  userId: string;
  role: Role;
  fullName: string;
  email: string;
  expiresAt: string;
}

export class AccountConflictError extends Error {
  constructor(public readonly field: 'email' | 'phoneNumber', message: string) {
    super(message);
    this.name = 'AccountConflictError';
  }
}

export interface SSOProfile {
  email: string;
  fullName: string;
  studentId: string;
  phoneNumber: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
}

export class AuthService {
  constructor(
    private readonly store: DataStore = DataStore.getInstance(),
    private readonly sessionManager: SessionManager = new SessionManager(store),
    private readonly ssoClient: SSOClient = new SSOClient(),
  ) {}

  listManagedAccounts(): ManagedAccount[] {
    return [...this.store.users.values()]
      .map(({ user, role, status }) => ({
        userId: user.getUserId(),
        fullName: user.getFullName(),
        email: user.getEmail(),
        phoneNumber: user.getPhoneNumber(),
        role,
        status,
      }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }

  setStudentBlocked(userId: string, blocked: boolean): ManagedAccount {
    const record = this.store.users.get(userId);
    if (!record) throw new Error('USER_NOT_FOUND');
    if (record.role !== Role.STUDENT) throw new Error('ONLY_STUDENT_ACCOUNTS');

    const status = blocked ? UserStatus.BLOCKED : UserStatus.ACTIVE;
    this.store.update('users', userId, { ...record, status });
    record.user.setStatus(status);

    if (blocked) {
      for (const [token, session] of this.store.sessions) {
        if (session.getUserId() === userId) this.sessionManager.destroySession(token);
      }
    }

    return { userId, fullName: record.user.getFullName(), email: record.user.getEmail(), phoneNumber: record.user.getPhoneNumber(), role: record.role, status };
  }

  validateRegisterData(dto: RegisterDTO): boolean {
    return this.getRegisterValidationMessage(dto) === null;
  }

  private getRegisterValidationMessage(dto: RegisterDTO): string | null {
    if (!dto || !dto.fullName?.trim() || !dto.email?.trim() || !dto.phoneNumber?.trim() || !dto.password) {
      return 'Vui lòng nhập đầy đủ họ tên, email, số điện thoại và mật khẩu.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dto.email.trim())) {
      return 'Email không đúng định dạng.';
    }
    if (dto.password.length < 6) {
      return 'Mật khẩu phải có ít nhất 6 ký tự.';
    }
    if (dto.password !== dto.confirmPassword) {
      return 'Mật khẩu xác nhận không khớp.';
    }
    return null;
  }

  checkAccountExists(email: string, phoneNumber: string): boolean {
    for (const record of this.store.users.values()) {
      if (record.user.getEmail().trim().toLowerCase() === email.trim().toLowerCase() || record.user.getPhoneNumber().trim() === phoneNumber.trim()) {
        return true;
      }
    }
    return false;
  }

  registerUser(dto: RegisterDTO): User {
    const validationMessage = this.getRegisterValidationMessage(dto);
    if (validationMessage) throw new Error(validationMessage);
    const normalizedEmail = dto.email.trim().toLowerCase();
    const normalizedPhone = dto.phoneNumber.trim();
    const emailExists = [...this.store.users.values()].some((record) => record.user.getEmail().trim().toLowerCase() === normalizedEmail);
    if (emailExists) {
      throw new AccountConflictError('email', 'Email này đã được sử dụng.');
    }
    const phoneExists = [...this.store.users.values()].some((record) => record.user.getPhoneNumber().trim() === normalizedPhone);
    if (phoneExists) {
      throw new AccountConflictError('phoneNumber', 'Số điện thoại này đã được sử dụng.');
    }

    const userId = uuidv4();
    const role = dto.role ?? Role.STUDENT;
    const user =
      role === Role.OPERATOR
        ? new Operator(userId, dto.fullName.trim(), normalizedEmail, normalizedPhone, dto.employeeId ?? '', UserStatus.ACTIVE)
        : new Student(userId, dto.fullName.trim(), normalizedEmail, normalizedPhone, dto.studentId ?? '', UserStatus.ACTIVE);

    this.store.save('users', userId, {
      user,
      passwordHash: dto.password,
      role,
      status: UserStatus.ACTIVE,
    });
    return user;
  }

  authenticate(email: string, pass: string): AuthToken {
    const normalizedEmail = email?.trim().toLowerCase();
    let matched = null;
    for (const record of this.store.users.values()) {
      if (record.user.getEmail().toLowerCase() === normalizedEmail) {
        matched = record;
        break;
      }
    }

    if (!matched || matched.passwordHash !== pass) {
      throw new Error('Tên đăng nhập hoặc mật khẩu không chính xác.');
    }

    if (matched.status === UserStatus.BLOCKED || matched.status === UserStatus.INACTIVE) {
      const statusMessage = matched.status === UserStatus.BLOCKED
        ? 'T\u00e0i kho\u1ea3n c\u1ee7a b\u1ea1n t\u1ea1m th\u1eddi b\u1ecb kh\u00f3a. Vui l\u00f2ng li\u00ean h\u1ec7 Ng\u01b0\u1eddi v\u1eadn h\u00e0nh.'
        : 'T\u00e0i kho\u1ea3n c\u1ee7a b\u1ea1n ng\u1eebng ho\u1ea1t đ\u1ed9ng. Vui l\u00f2ng li\u00ean h\u1ec7 Ng\u01b0\u1eddi v\u1eadn h\u00e0nh.';
      throw new Error(statusMessage);
    }

    const session = this.sessionManager.createSession(matched.user);
    return {
      token: session.getToken(),
      userId: matched.user.getUserId(),
      role: matched.role,
      fullName: matched.user.getFullName(),
      email: matched.user.getEmail(),
      expiresAt: session.getExpiresAt().toISOString(),
    };
  }

  async validateSSOToken(ssoToken: string): Promise<SSOProfile> {
    return this.ssoClient.verifyOAuthToken(ssoToken);
  }

  async loginWithSSO(ssoToken: string): Promise<AuthToken> {
    const profile = await this.validateSSOToken(ssoToken);
    let existing = null;
    for (const record of this.store.users.values()) {
      if (record.user.getEmail().trim().toLowerCase() === profile.email.trim().toLowerCase()) {
        existing = record;
        break;
      }
    }

    let user: User;
    if (!existing) {
      const temporaryPassword = uuidv4();
      user = this.registerUser({
        fullName: profile.fullName,
        email: profile.email,
        phoneNumber: profile.phoneNumber,
        password: temporaryPassword,
        confirmPassword: temporaryPassword,
        role: Role.STUDENT,
        studentId: profile.studentId,
      });
    } else {
      if (existing.status === UserStatus.BLOCKED || existing.status === UserStatus.INACTIVE) {
        throw new Error(existing.status === UserStatus.BLOCKED
          ? 'T\u00e0i kho\u1ea3n c\u1ee7a b\u1ea1n t\u1ea1m th\u1eddi b\u1ecb kh\u00f3a. Vui l\u00f2ng li\u00ean h\u1ec7 Ng\u01b0\u1eddi v\u1eadn h\u00e0nh.'
          : 'T\u00e0i kho\u1ea3n c\u1ee7a b\u1ea1n ng\u1eebng ho\u1ea1t đ\u1ed9ng. Vui l\u00f2ng li\u00ean h\u1ec7 Ng\u01b0\u1eddi v\u1eadn h\u00e0nh.');
      }
      user = existing.user;
    }

    const session = this.sessionManager.createSession(user);
    return {
      token: session.getToken(),
      userId: user.getUserId(),
      role: user.getRole(),
      fullName: user.getFullName(),
      email: user.getEmail(),
      expiresAt: session.getExpiresAt().toISOString(),
    };
  }

  invalidateSession(token: string): void {
    this.sessionManager.destroySession(token);
  }
}
