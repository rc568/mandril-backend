import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import envs from '@/config/envs';
import { USER_ROLES } from '@/shared/auth/domain/auth.constants';
import type { UserRole } from '@/shared/auth/domain/auth.types';
import type { Payload, RefreshPayload } from '@/shared/auth/types';
import { db, type Transaction } from '@/shared/db';
import { userTable } from '@/shared/db/schemas';
import { CustomError, errorMessages } from '@/shared/domain';
import { Bcrypt, Jwt } from '@/shared/libs';
import { createColumnReferences } from '@/shared/utils';
import type { LoginUserDto, RegisterUserDto, ResetUserPasswordDto, UpdateUserDto } from './auth.validator';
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
  getUsers = async (actorRole: UserRole) => {
    const roles = manageableRolesByRole[actorRole];
    if (roles.length === 0) return [];

    return await db.query.userTable.findMany({
      where: and(isNull(userTable.deletedAt), inArray(userTable.role, roles)),
      columns: columnsToSelect,
      orderBy: [asc(userTable.name), asc(userTable.id)],
    });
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

  private assertCanManageTarget = (actorId: string, actorRole: UserRole, target: { id: string; role: UserRole }) => {
    if (actorId === target.id || !manageableRolesByRole[actorRole].includes(target.role)) {
      throw CustomError.forbidden(errorMessages.auth.notAllowed);
    }
  };

  login = async (user: LoginUserDto) => {
    const userDb = await this.getByUserName(user.userName);

    const passwordDb = userDb?.password ?? 'XXX';
    const passwordMatch = await this.checkPassword(user.password, passwordDb);
    if (!userDb || !passwordMatch || userDb.deletedAt)
      throw CustomError.unauthorized(errorMessages.auth.loginInvalidCredentials);

    const { password: _password, deletedAt: _deletedAt, ...rest } = userDb;

    const payload = { userName: user.userName, role: userDb.role };

    try {
      const accessToken = await Jwt.generateAccessToken<Payload>({ ...payload, id: userDb.id });
      const refreshToken = await Jwt.generateRefreshToken<RefreshPayload>(payload);

      await db.update(userTable).set({ refreshToken: refreshToken }).where(eq(userTable.id, userDb.id));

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

  updateUser = async (userId: string, user: UpdateUserDto, actorId: string, actorRole: UserRole) => {
    const userDb = await this.getById(userId);
    if (!userDb || userDb.deletedAt) throw CustomError.notFound(errorMessages.auth.userNotFound);
    this.assertCanManageTarget(actorId, actorRole, userDb);

    if (user.userName && user.userName !== userDb.userName) {
      const userWithSameUserName = await this.getByUserName(user.userName);
      if (userWithSameUserName && userWithSameUserName.id !== userId) {
        throw CustomError.conflict(errorMessages.auth.userNameExists);
      }
    }

    const shouldInvalidateRefreshToken = Boolean(user.userName && user.userName !== userDb.userName);
    const [updatedUser] = await db
      .update(userTable)
      .set({
        ...user,
        updatedBy: actorId,
        ...(shouldInvalidateRefreshToken ? { refreshToken: null } : {}),
      })
      .where(eq(userTable.id, userId))
      .returning(createColumnReferences(columnsToSelect, userTable));

    return updatedUser;
  };

  resetPassword = async (userId: string, user: ResetUserPasswordDto, actorId: string, actorRole: UserRole) => {
    const userDb = await this.getById(userId);

    const passwordDb = userDb?.password ?? 'XXX';
    const passwordMatch = await this.checkPassword(user.password, passwordDb);

    if (!userDb || userDb.deletedAt) throw CustomError.notFound(errorMessages.auth.userNotFound);
    if (passwordMatch) {
      throw CustomError.conflict(errorMessages.auth.samePassword);
    }

    this.assertCanManageTarget(actorId, actorRole, userDb);

    const password = await Bcrypt.hash(user.password);
    await db
      .update(userTable)
      .set({ password, refreshToken: null, updatedBy: actorId })
      .where(eq(userTable.id, userId));
  };

  refresh = async (refreshToken: string) => {
    const decoded = await Jwt.verifyRefreshToken<Payload>(refreshToken);
    if (!decoded) throw CustomError.forbidden(errorMessages.auth.invalidJwt);

    const userDb = await db.query.userTable.findFirst({
      where: eq(userTable.userName, decoded.userName),
      columns: { id: true, refreshToken: true, userName: true, role: true, deletedAt: true },
    });

    if (!userDb || userDb.refreshToken !== refreshToken) throw CustomError.forbidden(errorMessages.auth.invalidJwt);
    if (userDb.deletedAt) throw CustomError.forbidden(errorMessages.auth.userNotFound);

    try {
      const accessToken = await Jwt.generateAccessToken<Payload>({
        userName: userDb.userName,
        role: userDb.role,
        id: userDb.id,
      });
      return accessToken;
    } catch (error) {
      throw CustomError.internalServer(errorMessages.auth.errorCreatingJwt, error as Error);
    }
  };

  logout = async (refreshToken: string) => {
    const decoded = await Jwt.verifyRefreshToken<Payload>(refreshToken);
    if (!decoded) throw CustomError.forbidden(errorMessages.auth.invalidJwt);

    const user = await db.query.userTable.findFirst({
      where: eq(userTable.userName, decoded.userName),
      columns: { id: true, refreshToken: true },
    });
    if (!user || user.refreshToken !== refreshToken) throw CustomError.forbidden(errorMessages.auth.invalidJwt);

    await db.update(userTable).set({ refreshToken: null }).where(eq(userTable.id, user.id));
    return true;
  };

  softDelete = async (userId: string, actorId: string, actorRole: UserRole) => {
    const user = await this.getById(userId);

    if (!user || user.deletedAt) throw CustomError.notFound(errorMessages.auth.userNotFound);
    this.assertCanManageTarget(actorId, actorRole, user);

    await db
      .update(userTable)
      .set({ refreshToken: null, deletedAt: new Date(), deletedBy: actorId })
      .where(eq(userTable.id, userId));
    return true;
  };
}
