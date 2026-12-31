import { constraintErrors } from './constraint-errors';
import { CustomError } from './custom.error';

type PostgresErrorDetails = { code: string; constraint?: string };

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
