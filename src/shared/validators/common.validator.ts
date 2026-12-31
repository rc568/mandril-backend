import type { ZodObject, ZodType } from 'zod';
import { z } from '@/shared/libs';
import { DEFAULT_LIMIT, DEFAULT_PAGE, errorMessages, PAGINATION_LIMITS, PHONE_NUMBER_REGEX } from '../domain';
import { isValueSerialSmall } from '../utils';

export const smallSerialIdSchema = z
  .string()
  .regex(/^[1-9]\d{0,4}$/, errorMessages.common.invalidIdType)
  .transform((val) => Number(val))
  .refine(isValueSerialSmall, errorMessages.common.invalidIdType);

export const uuidV4Schema = z.uuidv4(errorMessages.common.invalidIdType);

export const paramsIdSchema = z.object({ id: smallSerialIdSchema });

export const paramsUuidv4IdSchema = z.object({ id: uuidV4Schema });

export const generateParamsSchema = (schemaMap: Record<string, ZodType>): ZodObject => {
  return z.object(schemaMap);
};

const optionalPrice = z
  .string()
  .transform((val) => (/^-?\d+(\.\d*)?$/.test(val) ? parseFloat(val) : undefined))
  .optional();

const integerString = z.string().transform((val) => (/^-?\d+(\.\d*)?$/.test(val) ? parseInt(val) : undefined));

export const paginationQuerySchema = z.object({
  page: integerString.optional(),
  limit: integerString.optional(),
});

export const createPaginationQuerySchema = (
  options: { limitOptions?: readonly number[]; defaultLimit?: number } = {},
) => {
  const limitOptions = options.limitOptions ?? PAGINATION_LIMITS;
  const defaultLimit = options.defaultLimit ?? DEFAULT_LIMIT;

  return z.object({
    page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
    limit: z.coerce
      .number()
      .int()
      .refine((limit) => limitOptions.includes(limit))
      .catch(defaultLimit),
  });
};

export const infiniteScrollQuerySchema = z.object({
  offset: integerString.optional(),
  limit: integerString.optional(),
});

export const priceQuerySchema = z.object({
  minPrice: optionalPrice,
  maxPrice: optionalPrice,
});

export const baseStringType = z.string().trim().min(1);
export const booleanStringQuery = z
  .string()
  .transform((value) => value === 'true')
  .optional();

export const phoneNumberSchema = baseStringType
  .max(16)
  .regex(PHONE_NUMBER_REGEX, errorMessages.common.invalidPhoneNumber);
