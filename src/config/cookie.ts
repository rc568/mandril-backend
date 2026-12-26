import type { CookieOptions } from 'express-serve-static-core';
import envs from './envs';

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: envs.NODE_ENV === 'production',
  sameSite: 'strict',
  path: '/',
};

export const accessTokenOptions: CookieOptions = {
  ...cookieOptions,
  maxAge: envs.JWT_DURATION_MS,
};

export const refreshTokenOptions: CookieOptions = {
  ...cookieOptions,
  path: '/api/auth/token',
  maxAge: envs.JWT_REFRESH_DURATION_MS,
};
