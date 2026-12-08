import { Router, Request, Response } from 'express';
import { AccountConflictError, AuthService } from '../modules/m1_account/AuthService';
import { requireAuth, AuthenticatedRequest } from '../modules/m1_account/rbacMiddleware';
import { Role } from '../shared_core/enums';

export class AuthController {
  public readonly router = Router();

  constructor(private readonly authService: AuthService = new AuthService()) {
    this.router.post('/register', this.register.bind(this));
    this.router.post('/login', this.login.bind(this));
    this.router.post('/logout', requireAuth(), this.logout.bind(this));
    this.router.post('/sso', this.loginWithSSO.bind(this));
    this.router.get('/users', requireAuth([Role.OPERATOR]), this.listManagedAccounts.bind(this));
    this.router.patch('/users/:userId/status', requireAuth([Role.OPERATOR]), this.setManagedAccountStatus.bind(this));
  }

  register(req: Request, res: Response): void {
    try {
      const user = this.authService.registerUser(req.body);
      res.status(201).json({
        success: true,
        message: 'ÄÄƒng kÃ½ tÃ i khoáº£n thÃ nh cÃ´ng',
        data: { userId: user.getUserId(), email: user.getEmail(), role: user.getRole() },
      });
    } catch (err) {
      res.status(err instanceof AccountConflictError ? 409 : 400).json({ success: false, message: (err as Error).message });
    }
  }

  login(req: Request, res: Response): void {
    try {
      const token = this.authService.authenticate(req.body.email, req.body.password);
      res.json({ success: true, data: token });
    } catch (err) {
      res.status(401).json({ success: false, message: (err as Error).message });
    }
  }

  logout(req: AuthenticatedRequest, res: Response): void {
    if (req.user?.token) {
      this.authService.invalidateSession(req.user.token);
    }
    res.json({ success: true, message: 'ÄÄƒng xuáº¥t thÃ nh cÃ´ng' });
  }

  listManagedAccounts(_req: Request, res: Response): void {
    res.json({ success: true, data: this.authService.listManagedAccounts() });
  }

  setManagedAccountStatus(req: Request, res: Response): void {
    const status = req.body?.status;
    if (status !== 'ACTIVE' && status !== 'BLOCKED') {
      res.status(400).json({ success: false, message: 'Tráº¡ng thÃ¡i tÃ i khoáº£n khÃ´ng há»£p lá»‡.' });
      return;
    }
    try {
      const account = this.authService.setStudentBlocked(String(req.params.userId), status === 'BLOCKED');
      res.json({ success: true, message: status === 'BLOCKED' ? 'ÄÃ£ khÃ³a tÃ i khoáº£n.' : 'ÄÃ£ má»Ÿ khÃ³a tÃ i khoáº£n.', data: account });
    } catch (error) {
      const code = (error as Error).message;
      const statusCode = code === 'USER_NOT_FOUND' ? 404 : 400;
      const message = code === 'USER_NOT_FOUND'
        ? 'KhÃ´ng tÃ¬m tháº¥y tÃ i khoáº£n.'
        : 'Chá»‰ cÃ³ thá»ƒ khÃ³a hoáº·c má»Ÿ khÃ³a tÃ i khoáº£n sinh viÃªn.';
      res.status(statusCode).json({ success: false, message });
    }
  }

  async loginWithSSO(req: Request, res: Response): Promise<void> {
    try {
      const token = await this.authService.loginWithSSO(req.body.ssoToken);
      res.json({ success: true, data: token });
    } catch (err) {
      const message = (err as Error).message;
      res.status(401).json({ success: false, message: message === 'Invalid VNU-HCM SSO token' ? 'PhiÃªn xÃ¡c thá»±c ÄHQG-HCM khÃ´ng há»£p lá»‡.' : message });
    }
  }
}

