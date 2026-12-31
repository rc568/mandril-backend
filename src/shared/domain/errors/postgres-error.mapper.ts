import { errorMessages } from '../messages/error.messages';
import { CustomError } from './custom.error';

type PostgresErrorDetails = { code: string; constraint?: string };

const constraintErrors: Record<string, { code: string; statusCode: number; message: string }> = {
  product_slug_unique: { code: '23505', statusCode: 409, message: 'Ya existe un producto con ese slug.' },
  product_variant_code_unique: { code: '23505', statusCode: 409, message: 'Ya existe una variante con ese código.' },
  inventory_balance_pk: { code: '23505', statusCode: 409, message: errorMessages.common.databaseUniqueViolation },
  stock_movement_receipt_item_bucket_idx: {
    code: '23505',
    statusCode: 409,
    message: errorMessages.common.databaseUniqueViolation,
  },
  inventory_balance_product_variant_id_product_variant_id_fk: {
    code: '23503',
    statusCode: 409,
    message: errorMessages.common.databaseReferenceViolation,
  },
  inventory_balance_updated_by_user_id_fk: {
    code: '23503',
    statusCode: 409,
    message: errorMessages.common.databaseReferenceViolation,
  },
  inventory_balance_quantity_check: {
    code: '23514',
    statusCode: 400,
    message: errorMessages.inventory.invalidQuantity,
  },
  stock_movement_receipt_entry_check: {
    code: '23514',
    statusCode: 400,
    message: errorMessages.common.databaseConstraintViolation,
  },
  stock_movement_unit_cost_check: {
    code: '23514',
    statusCode: 400,
    message: errorMessages.inventory.invalidCost,
  },
};

const getPostgresErrorDetails = (error: unknown): PostgresErrorDetails | undefined => {
  const visited = new Set<unknown>();
  let current = error;

  while (current && typeof current === 'object' && !visited.has(current)) {
    visited.add(current);
    const candidate = current as { code?: unknown; constraint?: unknown; cause?: unknown };
    if (typeof candidate.code === 'string' && /^[0-9A-Z]{5}$/.test(candidate.code)) {
      return {
        code: candidate.code,
        ...(typeof candidate.constraint === 'string' ? { constraint: candidate.constraint } : {}),
      };
    }
    current = candidate.cause;
  }
};

export const mapPostgresError = (error: unknown): CustomError | undefined => {
  const details = getPostgresErrorDetails(error);
  if (!details?.constraint) return undefined;
  const mappedError = constraintErrors[details.constraint];
  if (!mappedError || mappedError.code !== details.code) return undefined;

  return mappedError.statusCode === 409
    ? CustomError.conflict(mappedError.message)
    : CustomError.badRequest(mappedError.message);
};
