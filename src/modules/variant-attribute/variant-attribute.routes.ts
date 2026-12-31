import { Router } from 'express';
import { adminEmployeeAccess, protectedRoute } from '@/shared/auth/auth-access';
import { validateRequest } from '@/shared/middlewares';
import {
  createPaginationQuerySchema,
  generateParamsSchema,
  paramsIdSchema,
  smallSerialIdSchema,
} from '@/shared/validators';
import { createVariantAttributeSchema, updateVariantAttributeSchema } from './schemas/variant-attribute.schema';
import {
  createVariantAttributeValueSchema,
  updateVariantAttributeValueSchema,
} from './schemas/variant-attribute-value.schema';
import { VariantAttributeController } from './variant-attribute.controller';
import { VariantAttributeService } from './variant-attribute.service';
import { VariantAttributeValueController } from './variant-attribute-value.controller';
import { VariantAttributeValueService } from './variant-attribute-value.service';

export class VariantAttributeRouter {
  static create() {
    const router = Router();

    const variantAttributeService = new VariantAttributeService();
    const variantAttributeController = new VariantAttributeController(variantAttributeService);

    const variantAttributeValueService = new VariantAttributeValueService();
    const variantAttributeValueController = new VariantAttributeValueController(variantAttributeValueService);

    router.get(
      '/',
      protectedRoute,
      validateRequest({ query: createPaginationQuerySchema() }),
      variantAttributeController.getAttributes,
    );
    router.get(
      '/:id',
      protectedRoute,
      validateRequest({ params: paramsIdSchema }),
      variantAttributeController.getAttributeById,
    );
    router.post(
      '/',
      adminEmployeeAccess,
      validateRequest({ body: createVariantAttributeSchema }),
      variantAttributeController.createAttribute,
    );
    router.patch(
      '/:id',
      adminEmployeeAccess,
      validateRequest({ params: paramsIdSchema, body: updateVariantAttributeSchema }),
      variantAttributeController.updateAttribute,
    );
    router.delete(
      '/:id',
      adminEmployeeAccess,
      validateRequest({ params: paramsIdSchema }),
      variantAttributeController.deleteAttribute,
    );

    router.get(
      '/:id/values',
      protectedRoute,
      validateRequest({ params: paramsIdSchema, query: createPaginationQuerySchema() }),
      variantAttributeValueController.getAllVariantAttributes,
    );
    router.post(
      '/:id/values',
      adminEmployeeAccess,
      validateRequest({ params: paramsIdSchema, body: createVariantAttributeValueSchema }),
      variantAttributeValueController.createValue,
    );
    router.patch(
      '/:attributeId/values/:valueId',
      adminEmployeeAccess,
      validateRequest({
        params: generateParamsSchema({ attributeId: smallSerialIdSchema, valueId: smallSerialIdSchema }),
        body: updateVariantAttributeValueSchema,
      }),
      variantAttributeValueController.updateValue,
    );
    router.delete(
      '/values/:id',
      adminEmployeeAccess,
      validateRequest({ params: paramsIdSchema }),
      variantAttributeValueController.deleteValue,
    );

    return router;
  }
}
