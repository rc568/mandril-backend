import { errorMessages } from '@/shared/domain';
import { z } from '@/shared/libs';
import { isValidSlug, isValueSerialSmall } from '@/shared/utils';
import { baseStringType, booleanStringQuery, createPaginationQuerySchema } from '@/shared/validators';

export const getCategoriesQuerySchema = createPaginationQuerySchema();

export const createCategorySchema = z.object({
  name: baseStringType.max(50),
  slug: baseStringType.refine(isValidSlug, errorMessages.common.slugFormat),
  parentId: z.number().refine(isValueSerialSmall, errorMessages.common.invalidIdType).optional(),
});

export const updateCategorySchema = createCategorySchema.partial();

export const deleteCategoryQuerySchema = z.object({
  force: booleanStringQuery,
});

export type CategoryDto = z.infer<typeof createCategorySchema>;
export type GetCategoriesQuery = z.infer<typeof getCategoriesQuerySchema>;
export type CategoryUpdateDto = Partial<CategoryDto>;
