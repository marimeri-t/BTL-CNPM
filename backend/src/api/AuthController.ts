import { Router, Request, Response } from 'express';
import { AuthService } from '../modules/m1_account/AuthService';
import { requireAuth, AuthenticatedRequest } from '../modules/m1_account/rbacMiddleware';

export class AuthController {
  public readonly router = Router();

  constructor(private readonly authService: AuthService = new AuthService()) {
    this.router.post('/register', this.register.bind(this));
    this.router.post('/login', this.login.bind(this));
    this.router.post('/logout', requireAuth(), this.logout.bind(this));
    this.router.post('/sso', this.loginWithSSO.bind(this));
  }

  register(req: Request, res: Response): void {
    try {
      const user = this.authService.registerUser(req.body);
      res.status(201).json({
        success: true,
        message: 'User registered successfully',
        data: { userId: user.getUserId(), email: user.getEmail(), role: user.getRole() },
      });
    } catch (err) {
      res.status(400).json({ success: false, message: (err as Error).message });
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
    res.json({ success: true, message: 'Logged out successfully' });
  }

  async loginWithSSO(req: Request, res: Response): Promise<void> {
    try {
      const token = await this.authService.loginWithSSO(req.body.ssoToken);
      res.json({ success: true, data: token });
    } catch (err) {
      res.status(401).json({ success: false, message: (err as Error).message });
    }
  }
}
