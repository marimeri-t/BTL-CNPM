export type Role = 'STUDENT' | 'OPERATOR';

export interface AuthState {
  token: string | null;
  userId: string | null;
  role: Role | null;
}

export interface ApiEnvelope<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
}
