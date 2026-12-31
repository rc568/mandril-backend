import type { Request, Response } from 'express';
import { accessTokenOptions, refreshTokenOptions } from '@/config/cookie';
import { requireAuth } from '@/shared/auth';
import { CustomError, errorMessages } from '@/shared/domain';
import type { AuthService } from './auth.service';

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  getUsers = async (req: Request, res: Response) => {
    requireAuth(req);
    const users = await this.authService.getUsers(req.user.role, req.validatedQuery);
    return res.sendSuccess({ data: users });
  };

  registerUser = async (req: Request, res: Response) => {
    requireAuth(req);
    const user = await this.authService.register(req.validatedBody, req.user.id, req.user.role);
    return res.sendSuccess({ data: user, statusCode: 201 });
  };

  updateUser = async (req: Request, res: Response) => {
    requireAuth(req);
    const user = await this.authService.updateUser(
      req.validatedParams.id,
      req.validatedBody,
      req.user.id,
      req.user.role,
    );
    return res.sendSuccess({ data: user });
  };

  resetPassword = async (req: Request, res: Response) => {
    requireAuth(req);
    await this.authService.resetPassword(req.validatedParams.id, req.validatedBody, req.user.id, req.user.role);
    return res.sendSuccess({ data: null });
  };

  loginUser = async (req: Request, res: Response) => {
    const userAgent = req.get('user-agent');
    const { user, accessToken, refreshToken } = await this.authService.login(req.validatedBody, userAgent);

    res.cookie('accessToken', accessToken, accessTokenOptions);
    res.cookie('refreshToken', refreshToken, refreshTokenOptions);

    return res.sendSuccess({ data: user });
  };

  checkAuth = async (req: Request, res: Response) => {
    requireAuth(req);
    const user = await this.authService.checkAuth(req.user.userName);
    return res.sendSuccess({ data: user });
  };

  refresh = async (req: Request, res: Response) => {
    const { refreshToken } = req.cookies;
    if (!refreshToken) throw CustomError.unauthorized(errorMessages.auth.missingToken);

    const accessToken = await this.authService.refresh(refreshToken);

    res.cookie('accessToken', accessToken, accessTokenOptions);

    return res.sendSuccess({ data: null });
  };

  logout = async (req: Request, res: Response) => {
    const { refreshToken } = req.cookies;
    if (!refreshToken) throw CustomError.unauthorized(errorMessages.auth.missingToken);

    await this.authService.logout(refreshToken);

    res.clearCookie('accessToken', accessTokenOptions);
    res.clearCookie('refreshToken', refreshTokenOptions);

    return res.sendSuccess({ data: null });
  };

  deleteUser = async (req: Request, res: Response) => {
    requireAuth(req);
    const { id } = req.validatedParams;
    const isDeleted = await this.authService.softDelete(id, req.user.id, req.user.role);

    if (isDeleted) return res.sendSuccess({ data: null });
  };
}
