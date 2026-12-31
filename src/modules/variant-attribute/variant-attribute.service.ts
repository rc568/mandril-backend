import { asc, count, eq } from 'drizzle-orm';
import {
  db,
  productVariantToValueTable,
  type Transaction,
  variantAttributeTable,
  variantAttributeValueTable,
} from '@/shared/db';
import { CustomError, DEFAULT_LIMIT, DEFAULT_PAGE, errorMessages, type PaginationQueryBase } from '@/shared/domain';
import { calculatePagination, createColumnReferences } from '@/shared/utils';
import { findAttributeById } from './domain/variant-attribute.repository';
import type { VariantAttributeDto, VariantAttributeUpdateDto } from './schemas/variant-attribute.schema';

const columnsToSelectBool = {
  id: true,
  name: true,
  description: true,
} as const;

export class VariantAttributeService {
  private nameExists = async (name: string, tx: Transaction): Promise<boolean> => {
    const attribute = await tx.query.variantAttributeTable.findFirst({
      where: eq(variantAttributeTable.name, name),
      columns: { id: true },
    });

    return !!attribute;
  };

  getAll = async ({ page = DEFAULT_PAGE, limit = DEFAULT_LIMIT }: Partial<PaginationQueryBase> = {}) => {
    const [total] = await db.select({ count: count() }).from(variantAttributeTable);
    const pagination = calculatePagination(total.count, page, limit);
    if (pagination.totalItems === 0) return { pagination, attributes: [] };

    const attributes = await db.query.variantAttributeTable.findMany({
      columns: columnsToSelectBool,
      orderBy: [asc(variantAttributeTable.name), asc(variantAttributeTable.id)],
      limit,
      offset: (page - 1) * limit,
    });
    return { pagination, attributes };
  };

  getById = async (id: number, tx?: Transaction) => {
    const attribute = await findAttributeById(id, tx);
    if (!attribute) throw CustomError.notFound(errorMessages.variantAttribue.notFound);

    return attribute;
  };

  create = async (attribute: VariantAttributeDto, userId: string) => {
    return await db.transaction(async (tx) => {
      if (await this.nameExists(attribute.name, tx)) {
        throw CustomError.conflict(errorMessages.variantAttribue.nameExists(attribute.name));
      }

      const [newAttribute] = await tx
        .insert(variantAttributeTable)
        .values({ ...attribute, createdBy: userId })
        .returning(createColumnReferences(columnsToSelectBool, variantAttributeTable));

      return newAttribute;
    });
  };

  delete = async (id: number): Promise<boolean> => {
    return await db.transaction(async (tx) => {
      await this.getById(id, tx);

      const attributeInUse = await tx.query.productVariantToValueTable.findFirst({
        where: eq(productVariantToValueTable.variantAttributeId, id),
        columns: { variantAttributeId: true },
      });
      if (attributeInUse) throw CustomError.conflict(errorMessages.variantAttribue.attributeIsReferenced);

      const attributeHasValues = await tx.query.variantAttributeValueTable.findFirst({
        where: eq(variantAttributeValueTable.variantAttributeId, id),
        columns: { id: true },
      });
      if (attributeHasValues) throw CustomError.conflict(errorMessages.variantAttribue.attributeHasValues);

      await tx.delete(variantAttributeTable).where(eq(variantAttributeTable.id, id));
      return true;
    });
  };

  update = async (id: number, attribute: VariantAttributeUpdateDto) => {
    return await db.transaction(async (tx) => {
      await this.getById(id, tx);

      if (attribute.name && (await this.nameExists(attribute.name, tx)))
        throw CustomError.conflict(errorMessages.variantAttribue.nameExists(attribute.name));

      const [updateCatalog] = await tx
        .update(variantAttributeTable)
        .set(attribute)
        .where(eq(variantAttributeTable.id, id))
        .returning(createColumnReferences(columnsToSelectBool, variantAttributeTable));

      return updateCatalog;
    });
  };
}
