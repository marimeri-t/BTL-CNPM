import { Request, Response, NextFunction } from 'express';
import { Role } from '../../shared_core/enums';
import { SessionManager } from './SessionManager';

export interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    role: Role;
    token: string;
  };
}

export function requireAuth(roles?: Role[]) {
  const sessionManager = new SessionManager();
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    if (!token) {
      res.status(401).json({ success: false, message: 'Unauthorized: Missing bearer token' });
      return;
    }

    const user = sessionManager.getUserByToken(token);
    if (!user) {
      res.status(401).json({ success: false, message: 'Unauthorized: Invalid or expired session' });
      return;
    }

    if (roles && roles.length > 0 && !roles.includes(user.getRole())) {
      res.status(403).json({ success: false, message: 'Forbidden: Insufficient role permissions' });
      return;
    }

    req.user = { userId: user.getUserId(), role: user.getRole(), token };
    next();
  };
}
