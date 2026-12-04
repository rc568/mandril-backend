import { and, eq } from 'drizzle-orm';
import {
  db,
  stockMovementTable,
  supplierOrderExpenseTable,
  supplierOrderProductTable,
  supplierOrderTable,
  type Transaction,
} from '@/shared/db';
import { CustomError, errorMessages } from '@/shared/domain';
import type {
  SupplierOrderExpenseCreateDto,
  SupplierOrderExpenseUpdateDto,
} from './schemas/supplier-order-expense.schema';

export class SupplierOrderExpenseService {
  private lockEditableOrder = async (orderId: string, tx: Transaction) => {
    const [order] = await tx
      .select({ status: supplierOrderTable.status, currency: supplierOrderTable.currency })
      .from(supplierOrderTable)
      .where(eq(supplierOrderTable.id, orderId))
      .for('update');
    if (!order) throw CustomError.notFound(errorMessages.supplierOrder.notFound);
    if (!['PREPARING', 'IN_TRANSIT', 'PARTIALLY_RECEIVED', 'RECEIVED'].includes(order.status)) {
      throw CustomError.conflict(errorMessages.supplierOrder.notEditable);
    }

    const [movement] = await tx
      .select({ id: stockMovementTable.id })
      .from(stockMovementTable)
      .where(eq(stockMovementTable.purchaseId, orderId))
      .limit(1);
    if (movement) throw CustomError.conflict(errorMessages.supplierOrder.costsAlreadyPosted);
    return order;
  };

  private validateExpense = (
    expense: Pick<SupplierOrderExpenseCreateDto, 'type' | 'description' | 'amountUsd' | 'amountPen'>,
    currency?: 'USD' | 'PEN' | null,
  ) => {
    if (expense.amountUsd == null && expense.amountPen == null) {
      throw CustomError.badRequest(errorMessages.supplierOrder.expenseAmountRequired);
    }
    if (expense.type === 'OTHER' && !expense.description?.trim()) {
      throw CustomError.badRequest(errorMessages.supplierOrder.expenseDescriptionRequired);
    }
    if ((currency === 'USD' && expense.amountUsd == null) || (currency === 'PEN' && expense.amountPen == null)) {
      throw CustomError.conflict(errorMessages.supplierOrder.expenseCurrencyAmountRequired);
    }
  };

  private updateOrderAudit = async (orderId: string, userId: string, tx: Transaction) => {
    await tx.update(supplierOrderTable).set({ updatedBy: userId }).where(eq(supplierOrderTable.id, orderId));
    await tx
      .update(supplierOrderProductTable)
      .set({ calculatedUnitCost: null, calculatedUnitCostPen: null, updatedBy: userId })
      .where(
        and(eq(supplierOrderProductTable.supplierOrderId, orderId), eq(supplierOrderProductTable.type, 'PURCHASE')),
      );
  };

  create = async (orderId: string, dto: SupplierOrderExpenseCreateDto, userId: string) => {
    return db.transaction(async (tx) => {
      const order = await this.lockEditableOrder(orderId, tx);
      this.validateExpense(dto, ['PARTIALLY_RECEIVED', 'RECEIVED'].includes(order.status) ? order.currency : undefined);
      const [expense] = await tx
        .insert(supplierOrderExpenseTable)
        .values({ ...dto, supplierOrderId: orderId, createdBy: userId })
        .returning();
      await this.updateOrderAudit(orderId, userId, tx);
      return expense;
    });
  };

  update = async (orderId: string, expenseId: string, dto: SupplierOrderExpenseUpdateDto, userId: string) => {
    if (!Object.values(dto).some((value) => value !== undefined)) {
      throw CustomError.badRequest(errorMessages.common.bodyEmpty);
    }
    return db.transaction(async (tx) => {
      const order = await this.lockEditableOrder(orderId, tx);
      const condition = and(
        eq(supplierOrderExpenseTable.id, expenseId),
        eq(supplierOrderExpenseTable.supplierOrderId, orderId),
      );
      const [expense] = await tx.select().from(supplierOrderExpenseTable).where(condition);
      if (!expense) throw CustomError.notFound(errorMessages.supplierOrder.expenseNotFound);

      this.validateExpense(
        {
          type: dto.type ?? expense.type,
          description: dto.description === undefined ? expense.description : dto.description,
          amountUsd: dto.amountUsd === undefined ? expense.amountUsd : dto.amountUsd,
          amountPen: dto.amountPen === undefined ? expense.amountPen : dto.amountPen,
        },
        ['PARTIALLY_RECEIVED', 'RECEIVED'].includes(order.status) ? order.currency : undefined,
      );
      const [updated] = await tx
        .update(supplierOrderExpenseTable)
        .set({ ...dto, updatedBy: userId })
        .where(condition)
        .returning();
      await this.updateOrderAudit(orderId, userId, tx);
      return updated;
    });
  };

  delete = async (orderId: string, expenseId: string, userId: string) => {
    return db.transaction(async (tx) => {
      await this.lockEditableOrder(orderId, tx);
      const [expense] = await tx
        .delete(supplierOrderExpenseTable)
        .where(and(eq(supplierOrderExpenseTable.id, expenseId), eq(supplierOrderExpenseTable.supplierOrderId, orderId)))
        .returning();
      if (!expense) throw CustomError.notFound(errorMessages.supplierOrder.expenseNotFound);
      await this.updateOrderAudit(orderId, userId, tx);
      return expense;
    });
  };
}
