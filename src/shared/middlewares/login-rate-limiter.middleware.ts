import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { CustomError, errorCodes, errorMessages } from '../domain';

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  skipSuccessfulRequests: true,
  keyGenerator: (req) =>
    `${ipKeyGenerator(req.ip ?? '')}:${String(req.body?.userName ?? '')
      .trim()
      .toLowerCase()}`,
  handler: (_req, _res, next) => {
    next(CustomError.tooManyRequests(errorMessages.common.tooManyTries, errorCodes.TOO_MANY_LOGIN_REQUESTS));
  },
});
