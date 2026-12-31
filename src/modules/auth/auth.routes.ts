import { Router } from 'express';
import { authenticatedRoute, userManagementAccess } from '@/shared/auth/auth-access';
import { loginLimiter, validateRequest } from '@/shared/middlewares';
import { paramsUuidv4IdSchema } from '@/shared/validators';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import {
  getUsersQuerySchema,
  loginUserSchema,
  registerUserSchema,
  resetUserPasswordSchema,
  updateUserSchema,
} from './auth.validator';

export class AuthRouter {
  static create() {
    const router = Router();

    const authService = new AuthService();
    const authController = new AuthController(authService);

    router.get('/check-auth', authenticatedRoute, authController.checkAuth);
    router.get(
      '/users',
      userManagementAccess,
      validateRequest({ query: getUsersQuerySchema }),
      authController.getUsers,
    );
    router.post(
      '/register',
      userManagementAccess,
      validateRequest({ body: registerUserSchema }),
      authController.registerUser,
    );
    router.post('/login', loginLimiter, validateRequest({ body: loginUserSchema }), authController.loginUser);
    router.post('/token/refresh', authController.refresh);
    router.post('/token/logout', authController.logout);
    router.patch(
      '/:id',
      userManagementAccess,
      validateRequest({ params: paramsUuidv4IdSchema, body: updateUserSchema }),
      authController.updateUser,
    );
    router.patch(
      '/:id/password-reset',
      userManagementAccess,
      validateRequest({ params: paramsUuidv4IdSchema, body: resetUserPasswordSchema }),
      authController.resetPassword,
    );
    router.delete(
      '/:id',
      userManagementAccess,
      validateRequest({ params: paramsUuidv4IdSchema }),
      authController.deleteUser,
    );

    return router;
  }
}
