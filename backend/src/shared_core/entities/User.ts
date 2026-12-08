import { Role, UserStatus } from '../enums';

export abstract class User {
  constructor(
    protected readonly userId: string,
    protected fullName: string,
    protected email: string,
    protected phoneNumber: string,
    protected role: Role,
    protected status: UserStatus = UserStatus.ACTIVE,
  ) {}

  getUserId(): string {
    return this.userId;
  }

  getFullName(): string {
    return this.fullName;
  }

  getEmail(): string {
    return this.email;
  }

  getPhoneNumber(): string {
    return this.phoneNumber;
  }

  getRole(): Role {
    return this.role;
  }

  getStatus(): UserStatus {
    return this.status;
  }

  setStatus(status: UserStatus): void {
    this.status = status;
  }
}

export class Student extends User {
  constructor(
    userId: string,
    fullName: string,
    email: string,
    phoneNumber: string,
    private readonly studentId: string,
    status: UserStatus = UserStatus.ACTIVE,
  ) {
    super(userId, fullName, email, phoneNumber, Role.STUDENT, status);
  }

  getStudentId(): string {
    return this.studentId;
  }
}

export class Operator extends User {
  constructor(
    userId: string,
    fullName: string,
    email: string,
    phoneNumber: string,
    private readonly employeeId: string,
    status: UserStatus = UserStatus.ACTIVE,
  ) {
    super(userId, fullName, email, phoneNumber, Role.OPERATOR, status);
  }

  getEmployeeId(): string {
    return this.employeeId;
  }
}
