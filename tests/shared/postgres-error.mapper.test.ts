import { describe, expect, it } from 'vitest';
import { mapPostgresError } from '@/shared/domain';

describe('mapPostgresError', () => {
  it('maps a known unique constraint to its specific conflict message', () => {
    const error = Object.assign(new Error('duplicate'), {
      code: '23505',
      constraint: 'product_slug_unique',
    });

    expect(mapPostgresError(error)).toMatchObject({
      statusCode: 409,
      message: 'Ya existe un producto con ese slug.',
    });
  });

  it('leaves unknown constraints unmapped', () => {
    const error = Object.assign(new Error('duplicate'), { code: '23505', constraint: 'unknown_unique' });

    expect(mapPostgresError(error)).toBeUndefined();
  });

  it('reads a PostgreSQL error wrapped in a query error cause', () => {
    const cause = Object.assign(new Error('duplicate'), { code: '23505', constraint: 'product_variant_code_unique' });
    const queryError = Object.assign(new Error('query failed'), { cause });

    expect(mapPostgresError(queryError)?.message).toBe('Ya existe una variante con ese código.');
  });

  it('does not translate other PostgreSQL codes', () => {
    expect(
      mapPostgresError(
        Object.assign(new Error('fk'), {
          code: '23503',
          constraint: 'inventory_balance_product_variant_id_product_variant_id_fk',
        }),
      ),
    ).toMatchObject({ statusCode: 409 });
    expect(
      mapPostgresError(
        Object.assign(new Error('check'), {
          code: '23514',
          constraint: 'inventory_balance_quantity_check',
        }),
      ),
    ).toMatchObject({ statusCode: 400 });
    expect(
      mapPostgresError(Object.assign(new Error('fk'), { code: '23503', constraint: 'unknown_fk' })),
    ).toBeUndefined();
    expect(mapPostgresError(new Error('unknown'))).toBeUndefined();
  });
});
