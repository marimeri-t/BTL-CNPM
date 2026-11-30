export class UserSession {
  constructor(
    private readonly sessionId: string,
    private readonly userId: string,
    private readonly token: string,
    private readonly expiresAt: Date,
  ) {}

  isValid(): boolean {
    return new Date() < this.expiresAt;
  }

  getSessionId(): string {
    return this.sessionId;
  }

  getToken(): string {
    return this.token;
  }

  getUserId(): string {
    return this.userId;
  }

  getExpiresAt(): Date {
    return this.expiresAt;
  }
}
