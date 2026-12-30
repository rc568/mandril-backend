import { z } from '@/shared/libs';
import {
  COLD_PRODUCTS_ORDER_BY_OPTIONS,
  DEFAULT_PAGE,
  PAGINATION_LIMITS,
  PAGINATION_SIZE,
  RANKING_PRODUCTS_ORDER_BY_OPTIONS,
} from './domain';

const rankingProductsOrderBySchema = z.enum(RANKING_PRODUCTS_ORDER_BY_OPTIONS).default('revenue_desc');
const coldProductOrderBySchema = z.enum(COLD_PRODUCTS_ORDER_BY_OPTIONS).default('name_asc');
const statsPaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
  limit: z.coerce
    .number()
    .int()
    .refine((limit) => (PAGINATION_LIMITS as readonly number[]).includes(limit))
    .catch(PAGINATION_SIZE),
});

export const rankingProductsQuerySchema = z
  .discriminatedUnion('view', [
    z.object({
      view: z.literal('historical'),
    }),
    z.object({
      view: z.literal('annual'),
      year: z.coerce.number().min(2020).max(2100),
    }),
    z.object({
      view: z.literal('monthly'),
      year: z.coerce.number().min(2020).max(2100),
      month: z.coerce.number().min(1).max(12),
    }),
  ])
  .and(statsPaginationQuerySchema)
  .and(
    z.object({
      orderBy: rankingProductsOrderBySchema,
    }),
  );

export const coldProductsQuerySchema = z
  .discriminatedUnion('view', [
    z.object({ view: z.literal('historical') }),
    z.object({
      view: z.literal('annual'),
      year: z.coerce.number().min(2020).max(2100),
    }),
    z.object({
      view: z.literal('monthly'),
      year: z.coerce.number().min(2020).max(2100),
      month: z.coerce.number().min(1).max(12),
    }),
  ])
  .and(z.object({ orderBy: coldProductOrderBySchema }))
  .and(statsPaginationQuerySchema);

export const salesSummaryQuerySchema = z
  .discriminatedUnion('view', [
    z.object({ view: z.literal('historical') }),
    z.object({
      view: z.literal('annual'),
      year: z.coerce.number().min(2020).max(2100),
    }),
    z.object({
      view: z.literal('monthly'),
      year: z.coerce.number().min(2020).max(2100),
      month: z.coerce.number().min(1).max(12),
    }),
    z.object({
      view: z.literal('range'),
      startDate: z.iso.datetime(),
      endDate: z.iso.datetime(),
    }),
  ])
  .and(
    z.object({
      channelId: z.coerce.number().int().min(1).optional(),
    }),
  );

export type RankingProductsQuery = z.infer<typeof rankingProductsQuerySchema>;
export type ColdProductsQuery = z.infer<typeof coldProductsQuerySchema>;
export type SalesSummaryQuery = z.infer<typeof salesSummaryQuerySchema>;
