import { v4 as uuidv4 } from 'uuid';
import { DataStore } from '../../infrastructure/persistence/DataStore';
import { User, UserSession } from '../../shared_core/entities';

export class SessionManager {
  constructor(private readonly store: DataStore = DataStore.getInstance()) {}

  createSession(user: User): UserSession {
    const sessionId = uuidv4();
    const token = `tok_${uuidv4()}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const session = new UserSession(sessionId, user.getUserId(), token, expiresAt);
    this.store.save('sessions', token, session);
    return session;
  }

  destroySession(token: string): void {
    this.store.delete('sessions', token);
  }

  destroyLocalSession(): void {
    // TODO: Clear local session cache if needed
  }

  getSession(token: string): UserSession | null {
    const session = this.store.findById<UserSession>('sessions', token);
    if (!session) return null;
    return session.isValid() ? session : null;
  }

  getUserByToken(token: string): User | null {
    const session = this.getSession(token);
    if (!session) return null;
    const record = this.store.users.get(session.getUserId());
    return record ? record.user : null;
  }
}
