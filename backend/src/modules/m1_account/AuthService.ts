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
  role?: Role;
  studentId?: string;
  employeeId?: string;
}

export interface LoginDTO {
  email: string;
  password: string;
}

export interface AuthToken {
  token: string;
  userId: string;
  role: Role;
  expiresAt: string;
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

  validateRegisterData(dto: RegisterDTO): boolean {
    if (!dto.fullName || !dto.email || !dto.phoneNumber || !dto.password) {
      return false;
    }
    return dto.password.length >= 6;
  }

  checkAccountExists(email: string, phoneNumber: string): boolean {
    for (const record of this.store.users.values()) {
      if (record.user.getEmail() === email || record.user.getPhoneNumber() === phoneNumber) {
        return true;
      }
    }
    return false;
  }

  registerUser(dto: RegisterDTO): User {
    if (!this.validateRegisterData(dto)) {
      throw new Error('Invalid registration data: password must be at least 6 characters');
    }
    if (this.checkAccountExists(dto.email, dto.phoneNumber)) {
      throw new Error('Account with email or phone number already exists');
    }

    const userId = uuidv4();
    const role = dto.role ?? Role.STUDENT;
    const user =
      role === Role.OPERATOR
        ? new Operator(userId, dto.fullName, dto.email, dto.phoneNumber, dto.employeeId ?? '', UserStatus.ACTIVE)
        : new Student(userId, dto.fullName, dto.email, dto.phoneNumber, dto.studentId ?? '', UserStatus.ACTIVE);

    this.store.save('users', userId, {
      user,
      passwordHash: dto.password,
      role,
      status: UserStatus.ACTIVE,
    });
    return user;
  }

  authenticate(email: string, pass: string): AuthToken {
    let matched = null;
    for (const record of this.store.users.values()) {
      if (record.user.getEmail() === email) {
        matched = record;
        break;
      }
    }

    if (!matched || matched.passwordHash !== pass) {
      throw new Error('Invalid email or password');
    }

    if (matched.status === UserStatus.BLOCKED || matched.status === UserStatus.INACTIVE) {
      throw new Error(`Account is ${matched.status}`);
    }

    const session = this.sessionManager.createSession(matched.user);
    return {
      token: session.getToken(),
      userId: matched.user.getUserId(),
      role: matched.role,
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
      if (record.user.getEmail() === profile.email) {
        existing = record;
        break;
      }
    }

    let user: User;
    if (!existing) {
      user = this.registerUser({
        fullName: profile.fullName,
        email: profile.email,
        phoneNumber: profile.phoneNumber,
        password: uuidv4(),
        role: Role.STUDENT,
        studentId: profile.studentId,
      });
    } else {
      if (existing.status === UserStatus.BLOCKED || existing.status === UserStatus.INACTIVE) {
        throw new Error(`Account is ${existing.status}`);
      }
      user = existing.user;
    }

    const session = this.sessionManager.createSession(user);
    return {
      token: session.getToken(),
      userId: user.getUserId(),
      role: user.getRole(),
      expiresAt: session.getExpiresAt().toISOString(),
    };
  }

  invalidateSession(token: string): void {
    this.sessionManager.destroySession(token);
  }
}
