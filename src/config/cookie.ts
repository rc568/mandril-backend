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
  maxAge: envs.COOKIE_ACCESS_JWT_MAX_AGE,
};

export const refreshTokenOptions: CookieOptions = {
  ...cookieOptions,
  path: '/api/auth/token',
  maxAge: envs.COOKIE_REFRESH_JWT_MAX_AGE,
};
