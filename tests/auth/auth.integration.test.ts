import cookieParser from 'cookie-parser';
import { eq } from 'drizzle-orm';
import express, { type Request, type Response } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthRouter } from '@/modules/auth';
import { protectedRoute } from '@/shared/auth/auth-access';
import { USER_ROLES } from '@/shared/auth/domain/auth.constants';
import { db, userSessionTable, userTable } from '@/shared/db';
import { errorMessages } from '@/shared/domain';
import { Bcrypt, Jwt } from '@/shared/libs';
import { errorHandler } from '@/shared/middlewares';
import { sendError, sendSuccess } from '@/shared/utils/api-response';
import { resetTestSchema } from '../support/schema';

const app = express();
app.use(express.json());
app.use(cookieParser());
app.response.sendSuccess = sendSuccess;
app.response.sendError = sendError;
app.use('/auth', AuthRouter.create());
app.get('/protected-route', protectedRoute, (_req: Request, res: Response) => res.sendSuccess({ data: { ok: true } }));
app.use(errorHandler);

let userSequence = 0;
const uniqueUserName = (prefix: string) => `${prefix}${(++userSequence).toString().padStart(3, '0')}`;

const createUser = async (role: (typeof USER_ROLES)[keyof typeof USER_ROLES], createdBy?: string) => {
  const [user] = await db
    .insert(userTable)
    .values({
      name: 'Test',
      lastName: 'User',
      userName: uniqueUserName('test'),
      email: null,
      password: await Bcrypt.hash('InitialPass1'),
      role,
      ...(createdBy ? { createdBy } : {}),
    })
    .returning({ id: userTable.id, userName: userTable.userName, role: userTable.role });

  return user;
};

const accessCookie = async (user: { id: string; userName: string; role: string }) =>
  `accessToken=${await Jwt.generateAccessToken(user)}`;

const cookieFrom = (response: request.Response, name: string) => {
  const setCookieHeader = response.headers['set-cookie'];
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : setCookieHeader ? [setCookieHeader] : [];
  const cookie = cookies?.find((value) => value.startsWith(`${name}=`));
  return cookie?.split(';', 1)[0];
};

beforeEach(async () => {
  await resetTestSchema();
});

describe('módulo auth', () => {
  it('aplica la jerarquía de creación, permite email opcional y rechaza customer', async () => {
    const superadmin = await createUser(USER_ROLES.SUPERADMIN);
    const superadminCookie = await accessCookie(superadmin);
    const adminResponse = await request(app)
      .post('/auth/register')
      .set('Cookie', superadminCookie)
      .send({
        name: 'Admin',
        lastName: 'Uno',
        userName: uniqueUserName('admin'),
        password: 'ValidPassword1',
        role: USER_ROLES.ADMIN,
      })
      .expect(201);

    expect(adminResponse.body).toMatchObject({ role: USER_ROLES.ADMIN, email: null });
    const adminCookie = await accessCookie(adminResponse.body);

    await request(app)
      .post('/auth/register')
      .set('Cookie', superadminCookie)
      .send({
        name: 'Empleado',
        lastName: 'Directo',
        userName: uniqueUserName('employee'),
        password: 'ValidPassword1',
        role: USER_ROLES.EMPLOYEE,
      })
      .expect(201);

    await request(app)
      .post('/auth/register')
      .set('Cookie', adminCookie)
      .send({
        name: 'Empleado',
        lastName: 'Uno',
        userName: uniqueUserName('employee'),
        password: 'ValidPassword1',
        role: USER_ROLES.EMPLOYEE,
      })
      .expect(201);

    await request(app)
      .post('/auth/register')
      .set('Cookie', adminCookie)
      .send({
        name: 'Admin',
        lastName: 'Dos',
        userName: uniqueUserName('admin'),
        password: 'ValidPassword1',
        role: USER_ROLES.ADMIN,
      })
      .expect(403);

    await request(app)
      .post('/auth/register')
      .set('Cookie', superadminCookie)
      .send({
        name: 'Cliente',
        lastName: 'Uno',
        userName: uniqueUserName('client'),
        password: 'ValidPassword1',
        role: 'customer',
      })
      .expect(400);
  });

  it('permite editar y restablecer usuarios de menor rango según el rol', async () => {
    const superadmin = await createUser(USER_ROLES.SUPERADMIN);
    const admin = await createUser(USER_ROLES.ADMIN, superadmin.id);
    const employee = await createUser(USER_ROLES.EMPLOYEE, admin.id);
    const superadminCookie = await accessCookie(superadmin);
    const adminCookie = await accessCookie(admin);

    const updateResponse = await request(app)
      .patch(`/auth/${employee.id}`)
      .set('Cookie', adminCookie)
      .send({ name: 'Nombre actualizado', lastName: 'Apellido actualizado' })
      .expect(200);
    expect(updateResponse.body).toMatchObject({ name: 'Nombre actualizado', lastName: 'Apellido actualizado' });

    await request(app).patch(`/auth/${admin.id}`).set('Cookie', adminCookie).send({ name: 'No permitido' }).expect(403);
    await request(app)
      .patch(`/auth/${admin.id}`)
      .set('Cookie', superadminCookie)
      .send({ userName: uniqueUserName('admin') })
      .expect(200);
  });

  it('permite cambiar entre admin y employee según jerarquía y revoca los refresh tokens', async () => {
    const superadmin = await createUser(USER_ROLES.SUPERADMIN);
    const admin = await createUser(USER_ROLES.ADMIN, superadmin.id);
    const employee = await createUser(USER_ROLES.EMPLOYEE, admin.id);
    const superadminCookie = await accessCookie(superadmin);
    const adminCookie = await accessCookie(admin);

    const employeeLogin = await request(app)
      .post('/auth/login')
      .send({ userName: employee.userName, password: 'InitialPass1' })
      .expect(200);
    const employeeAccessCookie = cookieFrom(employeeLogin, 'accessToken');
    const employeeRefreshCookie = cookieFrom(employeeLogin, 'refreshToken');
    expect(employeeAccessCookie).toBeDefined();
    expect(employeeRefreshCookie).toBeDefined();

    await request(app)
      .patch(`/auth/${employee.id}`)
      .set('Cookie', adminCookie)
      .send({ role: USER_ROLES.ADMIN })
      .expect(403);
    await request(app)
      .patch(`/auth/${employee.id}`)
      .set('Cookie', superadminCookie)
      .send({ role: USER_ROLES.SUPERADMIN })
      .expect(400);

    const promoted = await request(app)
      .patch(`/auth/${employee.id}`)
      .set('Cookie', superadminCookie)
      .send({ role: USER_ROLES.ADMIN })
      .expect(200);
    expect(promoted.body.role).toBe(USER_ROLES.ADMIN);
    await request(app)
      .post('/auth/token/refresh')
      .set('Cookie', employeeRefreshCookie as string)
      .expect(403);
    await request(app)
      .get('/auth/users')
      .set('Cookie', employeeAccessCookie as string)
      .expect(403);

    const promotedLogin = await request(app)
      .post('/auth/login')
      .send({ userName: employee.userName, password: 'InitialPass1' })
      .expect(200);
    expect(promotedLogin.body.role).toBe(USER_ROLES.ADMIN);
    const promotedAccessCookie = cookieFrom(promotedLogin, 'accessToken');
    const promotedRefreshCookie = cookieFrom(promotedLogin, 'refreshToken');
    expect(promotedAccessCookie).toBeDefined();
    expect(promotedRefreshCookie).toBeDefined();

    const demoted = await request(app)
      .patch(`/auth/${employee.id}`)
      .set('Cookie', superadminCookie)
      .send({ role: USER_ROLES.EMPLOYEE })
      .expect(200);
    expect(demoted.body.role).toBe(USER_ROLES.EMPLOYEE);
    await request(app)
      .post('/auth/token/refresh')
      .set('Cookie', promotedRefreshCookie as string)
      .expect(403);
    await request(app)
      .get('/auth/users')
      .set('Cookie', promotedAccessCookie as string)
      .expect(200);
  });

  it('lista solo usuarios gestionables y omite usuarios borrados', async () => {
    const superadmin = await createUser(USER_ROLES.SUPERADMIN);
    const admin = await createUser(USER_ROLES.ADMIN, superadmin.id);
    const peerAdmin = await createUser(USER_ROLES.ADMIN, superadmin.id);
    const employee = await createUser(USER_ROLES.EMPLOYEE, admin.id);
    const deletedEmployee = await createUser(USER_ROLES.EMPLOYEE, admin.id);

    await request(app)
      .delete(`/auth/${deletedEmployee.id}`)
      .set('Cookie', await accessCookie(admin))
      .expect(200);

    const superadminList = await request(app)
      .get('/auth/users?page=1&limit=24')
      .set('Cookie', await accessCookie(superadmin))
      .expect(200);
    expect(superadminList.body.pagination).toMatchObject({
      page: 1,
      pageSize: 24,
      totalItems: 3,
      totalPages: 1,
      nextPage: null,
      prevPage: null,
    });
    expect(superadminList.body.users).toHaveLength(3);
    expect(superadminList.body.users).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: admin.id, role: USER_ROLES.ADMIN }),
        expect.objectContaining({ id: peerAdmin.id, role: USER_ROLES.ADMIN }),
        expect.objectContaining({ id: employee.id, role: USER_ROLES.EMPLOYEE }),
      ]),
    );
    expect(superadminList.body.users.map((user: { id: string }) => user.id)).not.toContain(superadmin.id);
    expect(superadminList.body.users.map((user: { id: string }) => user.id)).not.toContain(deletedEmployee.id);
    expect(superadminList.body.users[0]).not.toHaveProperty('password');
    expect(superadminList.body.users[0]).not.toHaveProperty('refreshToken');

    const adminList = await request(app)
      .get('/auth/users')
      .set('Cookie', await accessCookie(admin))
      .expect(200);
    expect(adminList.body.pagination.totalItems).toBe(1);
    expect(adminList.body.users).toHaveLength(1);
    expect(adminList.body.users[0]).toMatchObject({ id: employee.id, role: USER_ROLES.EMPLOYEE });

    await request(app)
      .get('/auth/users')
      .set('Cookie', await accessCookie(employee))
      .expect(403);
    await request(app).get('/auth/users').expect(401);
  });

  it('invalida refresh tokens al cambiar el username', async () => {
    const superadmin = await createUser(USER_ROLES.SUPERADMIN);
    const admin = await createUser(USER_ROLES.ADMIN, superadmin.id);
    const employee = await createUser(USER_ROLES.EMPLOYEE, admin.id);
    const loginResponse = await request(app)
      .post('/auth/login')
      .send({ userName: employee.userName, password: 'InitialPass1' })
      .expect(200);
    const refreshCookie = cookieFrom(loginResponse, 'refreshToken');
    expect(refreshCookie).toBeDefined();

    await request(app)
      .patch(`/auth/${employee.id}`)
      .set('Cookie', await accessCookie(admin))
      .send({ userName: uniqueUserName('renamed') })
      .expect(200);

    await request(app)
      .post('/auth/token/refresh')
      .set('Cookie', refreshCookie as string)
      .expect(403);
  });

  it('restablece la contraseña e invalida el refresh token anterior', async () => {
    const superadmin = await createUser(USER_ROLES.SUPERADMIN);
    const admin = await createUser(USER_ROLES.ADMIN, superadmin.id);
    const employee = await createUser(USER_ROLES.EMPLOYEE, admin.id);
    const adminCookie = await accessCookie(admin);
    const employeeLogin = await request(app)
      .post('/auth/login')
      .send({ userName: employee.userName, password: 'InitialPass1' })
      .expect(200);
    const refreshCookie = cookieFrom(employeeLogin, 'refreshToken');
    expect(refreshCookie).toBeDefined();

    await request(app)
      .patch(`/auth/${employee.id}/password-reset`)
      .set('Cookie', adminCookie)
      .send({ password: 'InitialPass1' })
      .expect(409);

    await request(app)
      .patch(`/auth/${employee.id}/password-reset`)
      .set('Cookie', adminCookie)
      .send({ password: 'ReplacementPass1' })
      .expect(200);

    await request(app)
      .patch(`/auth/${admin.id}/password-reset`)
      .set('Cookie', await accessCookie(superadmin))
      .send({ password: 'AdminReplacement1' })
      .expect(200);
    await request(app)
      .patch(`/auth/${admin.id}/password-reset`)
      .set('Cookie', adminCookie)
      .send({ password: 'AnotherPassword1' })
      .expect(403);

    await request(app)
      .post('/auth/token/refresh')
      .set('Cookie', refreshCookie as string)
      .expect(403);
    await request(app).post('/auth/login').send({ userName: employee.userName, password: 'InitialPass1' }).expect(401);
    await request(app)
      .post('/auth/login')
      .send({ userName: employee.userName, password: 'ReplacementPass1' })
      .expect(200);
  });

  it('aplica la matriz de borrado y prohíbe borrar al propio usuario', async () => {
    const superadmin = await createUser(USER_ROLES.SUPERADMIN);
    const admin = await createUser(USER_ROLES.ADMIN, superadmin.id);
    const employee = await createUser(USER_ROLES.EMPLOYEE, admin.id);
    const adminCookie = await accessCookie(admin);
    const employeeLogin = await request(app)
      .post('/auth/login')
      .send({ userName: employee.userName, password: 'InitialPass1' })
      .expect(200);
    const refreshCookie = cookieFrom(employeeLogin, 'refreshToken');
    expect(refreshCookie).toBeDefined();

    await request(app).delete(`/auth/${employee.id}`).set('Cookie', adminCookie).expect(200);
    await request(app)
      .post('/auth/token/refresh')
      .set('Cookie', refreshCookie as string)
      .expect(403);
    await request(app).delete(`/auth/${admin.id}`).set('Cookie', adminCookie).expect(403);
    await request(app).delete(`/auth/${superadmin.id}`).set('Cookie', adminCookie).expect(403);
    await request(app)
      .delete(`/auth/${admin.id}`)
      .set('Cookie', await accessCookie(superadmin))
      .expect(200);
  });

  it('valida cookies de sesión y excluye superadmin de protectedRoute', async () => {
    const employee = await createUser(USER_ROLES.EMPLOYEE);
    const superadmin = await createUser(USER_ROLES.SUPERADMIN);
    const loginResponse = await request(app)
      .post('/auth/login')
      .send({ userName: employee.userName, password: 'InitialPass1' })
      .expect(200);
    const accessTokenCookie = cookieFrom(loginResponse, 'accessToken');
    const refreshTokenCookie = cookieFrom(loginResponse, 'refreshToken');

    expect(accessTokenCookie).toBeDefined();
    expect(refreshTokenCookie).toBeDefined();
    await request(app)
      .get('/auth/check-auth')
      .set('Cookie', accessTokenCookie as string)
      .expect(200);
    await request(app)
      .get('/protected-route')
      .set('Cookie', accessTokenCookie as string)
      .expect(200);
    await request(app)
      .get('/protected-route')
      .set('Cookie', await accessCookie(superadmin))
      .expect(403);
    await request(app).get('/auth/check-auth').set('Cookie', 'accessToken=invalid').expect(401);
    await request(app)
      .post('/auth/login')
      .send({ userName: uniqueUserName('missing'), password: 'InitialPass1' })
      .expect(401);

    await request(app)
      .post('/auth/token/refresh')
      .set('Cookie', refreshTokenCookie as string)
      .expect(200);
    await request(app)
      .post('/auth/token/logout')
      .set('Cookie', refreshTokenCookie as string)
      .expect(200);
    await request(app)
      .post('/auth/token/refresh')
      .set('Cookie', refreshTokenCookie as string)
      .expect(403);
  });

  it('guarda el user-agent de la sesión respetando el límite de 255 caracteres', async () => {
    const employee = await createUser(USER_ROLES.EMPLOYEE);
    const userAgent = 'A'.repeat(300);

    await request(app)
      .post('/auth/login')
      .set('User-Agent', userAgent)
      .send({ userName: employee.userName, password: 'InitialPass1' })
      .expect(200);

    const session = await db.query.userSessionTable.findFirst({
      where: eq(userSessionTable.userId, employee.id),
      columns: { userAgent: true },
    });
    expect(session?.userAgent).toBe(userAgent.slice(0, 255));
  });

  it('limita los fallos de login por IP y usuario, sin contar accesos válidos', async () => {
    const employee = await createUser(USER_ROLES.EMPLOYEE);
    const otherEmployee = await createUser(USER_ROLES.EMPLOYEE);

    for (let attempt = 0; attempt < 4; attempt++) {
      await request(app)
        .post('/auth/login')
        .send({ userName: employee.userName, password: 'InitialPass1' })
        .expect(200);
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      await request(app)
        .post('/auth/login')
        .send({ userName: employee.userName, password: 'WrongPassword1' })
        .expect(401);
    }

    const limitedResponse = await request(app)
      .post('/auth/login')
      .send({ userName: employee.userName, password: 'WrongPassword1' })
      .expect(429);
    expect(limitedResponse.body.message).toBe(errorMessages.common.tooManyTries);

    await request(app)
      .post('/auth/login')
      .send({ userName: otherEmployee.userName, password: 'InitialPass1' })
      .expect(200);
  });
});
