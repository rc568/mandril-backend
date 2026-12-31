import { randomUUID } from 'node:crypto';
import { and, asc, count, eq, inArray, isNull } from 'drizzle-orm';
import envs from '@/config/envs';
import { USER_ROLES } from '@/shared/auth/domain/auth.constants';
import type { UserRole } from '@/shared/auth/domain/auth.types';
import type { Payload, RefreshPayload } from '@/shared/auth/types';
import { db, type Transaction } from '@/shared/db';
import { userSessionTable, userTable } from '@/shared/db/schemas';
import { CustomError, DEFAULT_LIMIT, DEFAULT_PAGE, errorMessages } from '@/shared/domain';
import { Bcrypt, hashToken, Jwt } from '@/shared/libs';
import { calculatePagination, createColumnReferences } from '@/shared/utils';
import type {
  GetUsersQuery,
  LoginUserDto,
  RegisterUserDto,
  ResetUserPasswordDto,
  UpdateUserDto,
} from './auth.validator';
import { USER_PASSWORD_REGEX } from './domain';

const columnsToSelect = {
  id: true,
  userName: true,
  name: true,
  lastName: true,
  email: true,
  role: true,
} as const;

const manageableRolesByRole: Record<UserRole, UserRole[]> = {
  [USER_ROLES.SUPERADMIN]: [USER_ROLES.ADMIN, USER_ROLES.EMPLOYEE],
  [USER_ROLES.ADMIN]: [USER_ROLES.EMPLOYEE],
  [USER_ROLES.EMPLOYEE]: [],
};

export class AuthService {
  getUsers = async (
    actorRole: UserRole,
    { page = DEFAULT_PAGE, limit = DEFAULT_LIMIT }: Partial<GetUsersQuery> = {},
  ) => {
    const roles = manageableRolesByRole[actorRole];
    const emptyPagination = calculatePagination(0, page, limit);
    if (roles.length === 0) return { pagination: emptyPagination, users: [] };

    const conditions = and(isNull(userTable.deletedAt), inArray(userTable.role, roles));
    const [total] = await db.select({ count: count() }).from(userTable).where(conditions);
    const pagination = calculatePagination(total.count, page, limit);
    if (pagination.totalItems === 0) return { pagination, users: [] };

    const users = await db.query.userTable.findMany({
      where: conditions,
      columns: columnsToSelect,
      orderBy: [asc(userTable.name), asc(userTable.id)],
      limit,
      offset: (page - 1) * limit,
    });
    return { pagination, users };
  };

  bootstrapSuperadmin = async () => {
    const existingUser = await db.query.userTable.findFirst({ columns: { id: true } });
    if (existingUser) return false;

    const password = envs.BOOTSTRAP_SUPERADMIN_PASSWORD;
    if (!password || password.length < 8 || password.length > 128 || !USER_PASSWORD_REGEX.test(password)) {
      throw CustomError.internalServer(errorMessages.auth.bootstrapSuperadminPasswordInvalid);
    }

    await db.insert(userTable).values({
      name: 'Superadmin',
      lastName: 'Bootstrap',
      userName: 'superadmin',
      email: null,
      password: await Bcrypt.hash(password),
      role: USER_ROLES.SUPERADMIN,
    });
    return true;
  };

  private getByEmail = async (email: string, tx?: Transaction) => {
    const user = await (tx ?? db).query.userTable.findFirst({
      where: eq(userTable.email, email),
      columns: { ...columnsToSelect, password: true, deletedAt: true },
    });
    return user;
  };

  private getByUserName = async (userName: string, tx?: Transaction) => {
    const user = await (tx ?? db).query.userTable.findFirst({
      where: eq(userTable.userName, userName),
      columns: { ...columnsToSelect, password: true, deletedAt: true },
    });
    return user;
  };

  private getById = async (id: string, tx?: Transaction) => {
    const user = await (tx ?? db).query.userTable.findFirst({
      where: eq(userTable.id, id),
      columns: { id: true, userName: true, role: true, deletedAt: true, password: true },
    });
    return user;
  };

  private checkPassword = async (password: string, passwordToCompare: string) => {
    return await Bcrypt.compare(password, passwordToCompare);
  };

  private revokeUserSessions = async (userId: string, tx: Transaction) => {
    await tx.delete(userSessionTable).where(eq(userSessionTable.userId, userId));
  };

  private assertCanManageTarget = (actorId: string, actorRole: UserRole, target: { id: string; role: UserRole }) => {
    if (actorId === target.id || !manageableRolesByRole[actorRole].includes(target.role)) {
      throw CustomError.forbidden(errorMessages.auth.notAllowed);
    }
  };

  login = async (user: LoginUserDto, userAgent?: string) => {
    const userDb = await this.getByUserName(user.userName);

    const passwordDb = userDb?.password ?? 'XXX';
    const passwordMatch = await this.checkPassword(user.password, passwordDb);
    if (!userDb || !passwordMatch || userDb.deletedAt)
      throw CustomError.unauthorized(errorMessages.auth.loginInvalidCredentials);

    const { password: _password, deletedAt: _deletedAt, ...rest } = userDb;

    const payload = { userName: user.userName, role: userDb.role };

    try {
      const accessToken = await Jwt.generateAccessToken<Payload>({ ...payload, id: userDb.id });

      const sessionId = randomUUID();
      const refreshToken = await Jwt.generateRefreshToken<RefreshPayload>({ id: userDb.id, sessionId: sessionId });

      await db.insert(userSessionTable).values({
        id: sessionId,
        userId: userDb.id,
        refreshTokenHash: hashToken(refreshToken),
        userAgent: userAgent ? Array.from(userAgent).slice(0, 255).join('') : null,
        expiresAt: new Date(Date.now() + envs.COOKIE_REFRESH_JWT_MAX_AGE),
      });

      return {
        user: rest,
        accessToken,
        refreshToken,
      };
    } catch (error) {
      throw CustomError.internalServer(errorMessages.auth.errorCreatingJwt, error as Error);
    }
  };

  register = async (user: RegisterUserDto, createdBy: string, createdByRole: UserRole) => {
    if (!manageableRolesByRole[createdByRole].includes(user.role)) {
      throw CustomError.forbidden(errorMessages.auth.notAllowed);
    }
    if (user.email && (await this.getByEmail(user.email))) throw CustomError.conflict(errorMessages.auth.emailExists);
    if (await this.getByUserName(user.userName)) throw CustomError.conflict(errorMessages.auth.userNameExists);

    const { password, ...rest } = user;
    const hashPassword = await Bcrypt.hash(password);

    const [newUser] = await db
      .insert(userTable)
      .values({ ...rest, password: hashPassword, createdBy: createdBy })
      .returning(createColumnReferences(columnsToSelect, userTable));

    return newUser;
  };

  checkAuth = async (userName: string) => {
    const userDb = await this.getByUserName(userName);
    if (!userDb || userDb.deletedAt) throw CustomError.unauthorized(errorMessages.auth.userNotFound);

    const { password: _password, deletedAt: _deletedAt, ...user } = userDb;

    return user;
  };

  updateUser = async (userId: string, userDto: UpdateUserDto, actorId: string, actorRole: UserRole) => {
    return await db.transaction(async (tx) => {
      const [userDb] = await tx
        .select({
          id: userTable.id,
          userName: userTable.userName,
          role: userTable.role,
          deletedAt: userTable.deletedAt,
        })
        .from(userTable)
        .where(eq(userTable.id, userId))
        .for('update');

      if (!userDb || userDb.deletedAt) throw CustomError.notFound(errorMessages.auth.userNotFound);
      this.assertCanManageTarget(actorId, actorRole, userDb);

      if (userDto.role && userDto.role !== userDb.role) {
        this.assertCanManageTarget(actorId, actorRole, { ...userDb, role: userDto.role });
      }

      if (userDto.userName && userDto.userName !== userDb.userName) {
        const userWithSameUserName = await this.getByUserName(userDto.userName, tx);
        if (userWithSameUserName && userWithSameUserName.id !== userId) {
          throw CustomError.conflict(errorMessages.auth.userNameExists);
        }
      }

      const shouldInvalidateRefreshToken = Boolean(
        (userDto.userName && userDto.userName !== userDb.userName) || (userDto.role && userDto.role !== userDb.role),
      );

      const [updatedUser] = await tx
        .update(userTable)
        .set({
          ...userDto,
          updatedBy: actorId,
        })
        .where(eq(userTable.id, userId))
        .returning(createColumnReferences(columnsToSelect, userTable));

      if (shouldInvalidateRefreshToken) {
        await this.revokeUserSessions(userId, tx);
      }

      return updatedUser;
    });
  };

  resetPassword = async (userId: string, userDto: ResetUserPasswordDto, actorId: string, actorRole: UserRole) => {
    const userDb = await this.getById(userId);

    const passwordDb = userDb?.password ?? 'XXX';
    const passwordMatch = await this.checkPassword(userDto.password, passwordDb);

    if (!userDb || userDb.deletedAt) throw CustomError.notFound(errorMessages.auth.userNotFound);
    if (passwordMatch) {
      throw CustomError.conflict(errorMessages.auth.samePassword);
    }

    this.assertCanManageTarget(actorId, actorRole, userDb);

    const password = await Bcrypt.hash(userDto.password);
    await db.transaction(async (tx) => {
      await tx.update(userTable).set({ password, updatedBy: actorId }).where(eq(userTable.id, userId));
      await this.revokeUserSessions(userId, tx);
    });
  };

  refresh = async (refreshToken: string) => {
    const decoded = await Jwt.verifyRefreshToken<RefreshPayload>(refreshToken);
    if (!decoded) throw CustomError.forbidden(errorMessages.auth.invalidJwt);

    const userSessionDb = await db.query.userSessionTable.findFirst({
      where: eq(userSessionTable.id, decoded.sessionId),
      with: { user: { columns: { userName: true, role: true, deletedAt: true } } },
    });

    if (
      !userSessionDb ||
      userSessionDb.refreshTokenHash !== hashToken(refreshToken) ||
      userSessionDb.expiresAt <= new Date()
    ) {
      throw CustomError.forbidden(errorMessages.auth.invalidJwt);
    }
    if (!userSessionDb.user || userSessionDb.user.deletedAt) {
      throw CustomError.forbidden(errorMessages.auth.userNotFound);
    }

    try {
      const accessToken = await Jwt.generateAccessToken<Payload>({
        id: userSessionDb.userId,
        userName: userSessionDb.user.userName,
        role: userSessionDb.user.role,
      });
      return accessToken;
    } catch (error) {
      throw CustomError.internalServer(errorMessages.auth.errorCreatingJwt, error as Error);
    }
  };

  logout = async (refreshToken: string) => {
    const decoded = await Jwt.verifyRefreshToken<RefreshPayload>(refreshToken);
    if (!decoded) throw CustomError.forbidden(errorMessages.auth.invalidJwt);

    const userSessionDb = await db.query.userSessionTable.findFirst({
      where: eq(userSessionTable.id, decoded.sessionId),
    });

    if (
      !userSessionDb ||
      userSessionDb.refreshTokenHash !== hashToken(refreshToken) ||
      userSessionDb.expiresAt <= new Date()
    ) {
      throw CustomError.forbidden(errorMessages.auth.invalidJwt);
    }

    await db.delete(userSessionTable).where(eq(userSessionTable.id, decoded.sessionId));

    return true;
  };

  softDelete = async (userId: string, actorId: string, actorRole: UserRole) => {
    const user = await this.getById(userId);

    if (!user || user.deletedAt) throw CustomError.notFound(errorMessages.auth.userNotFound);
    this.assertCanManageTarget(actorId, actorRole, user);

    await db.transaction(async (tx) => {
      await tx.update(userTable).set({ deletedAt: new Date(), deletedBy: actorId }).where(eq(userTable.id, userId));
      await this.revokeUserSessions(userId, tx);
    });
    return true;
  };
}
