import type { NextFunction, Request, Response } from 'express-serve-static-core';
import { eq } from 'drizzle-orm';
import type { Payload } from '@/shared/auth';
import { db } from '@/shared/db';
import { userTable } from '@/shared/db/schemas';
import { CustomError, errorMessages } from '@/shared/domain';
import { Jwt } from '@/shared/libs/jwt';

export const authenticateToken = async (req: Request, _res: Response, next: NextFunction) => {
  const { accessToken } = req.cookies;
  if (!accessToken) throw CustomError.unauthorized(errorMessages.auth.missingToken);

  const decoded = await Jwt.verifyAccessToken<Payload>(accessToken);
  if (!decoded || !decoded.id || !decoded.userName || !decoded.role) {
    throw CustomError.unauthorized(errorMessages.auth.invalidJwt);
  }

  const userDb = await db.query.userTable.findFirst({
    where: eq(userTable.id, decoded.id),
    columns: { userName: true, role: true, deletedAt: true },
  });
  if (!userDb || userDb.deletedAt || userDb.userName !== decoded.userName || userDb.role !== decoded.role) {
    throw CustomError.unauthorized(errorMessages.auth.invalidJwt);
  }

  req.user = {
    id: decoded.id,
    userName: userDb.userName,
    role: userDb.role,
  };
  next();
};
