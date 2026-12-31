import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '@/shared/middlewares';
import { sendError } from '@/shared/utils/api-response';

const app = express();
app.response.sendError = sendError;
app.get('/duplicate', (_req, _res, next) => {
  const cause = Object.assign(new Error('private database detail'), {
    code: '23505',
    constraint: 'unknown_unique_constraint',
  });
  next(Object.assign(new Error('query failed'), { cause }));
});
app.use(errorHandler);

describe('errorHandler', () => {
  it('returns an internal error for an unknown constraint without exposing database details', async () => {
    const response = await request(app).get('/duplicate').expect(500);

    expect(response.body.message).toBe('Error en el servidor. Contacte con el administrador.');
    expect(JSON.stringify(response.body)).not.toContain('private database detail');
    expect(JSON.stringify(response.body)).not.toContain('unknown_unique_constraint');
  });
});
