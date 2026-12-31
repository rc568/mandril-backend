import { errorMessages } from '../messages';

export const constraintErrors: Record<string, { code: string; statusCode: number; message: string }> = {
  product_slug_unique: { code: '23505', statusCode: 409, message: errorMessages.product.slugExists() },
  product_variant_code_unique: { code: '23505', statusCode: 409, message: errorMessages.product.codeExists() },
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
