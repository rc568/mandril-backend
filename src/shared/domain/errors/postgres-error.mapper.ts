import { errorMessages } from '../messages/error.messages';
import { CustomError } from './custom.error';

type PostgresErrorDetails = { code: string; constraint?: string };

const uniqueConstraintMessages: Record<string, string> = {
  product_slug_unique: 'Ya existe un producto con ese slug.',
  product_variant_code_unique: 'Ya existe una variante con ese código.',
  product_images_variant_position_unique: errorMessages.product.imageConstraintConflict,
  product_images_variant_primary_unique: errorMessages.product.imageConstraintConflict,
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
  if (!details || details.code !== '23505') return undefined;

  const message = details.constraint ? uniqueConstraintMessages[details.constraint] : undefined;
  return CustomError.conflict(message ?? errorMessages.common.databaseUniqueViolation);
};
