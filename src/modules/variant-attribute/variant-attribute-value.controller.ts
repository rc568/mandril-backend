import type { Request, Response } from 'express';
import { requireAuth } from '@/shared/auth';
import type { VariantAttributeValueService } from './variant-attribute-value.service';

export class VariantAttributeValueController {
  constructor(private readonly variantAttributeService: VariantAttributeValueService) {}

  getAllVariantAttributes = async (req: Request, res: Response) => {
    const { id } = req.validatedParams;
    const attributes = await this.variantAttributeService.getAllById(id, req.validatedQuery);
    res.sendSuccess({ data: attributes });
  };

  createValue = async (req: Request, res: Response) => {
    requireAuth(req);
    const valueCreated = await this.variantAttributeService.create(
      req.validatedParams.id,
      req.validatedBody,
      req.user.id,
    );
    res.sendSuccess({ data: valueCreated, statusCode: 201 });
  };

  deleteValue = async (req: Request, res: Response) => {
    const { id } = req.validatedParams;
    await this.variantAttributeService.delete(id);
    return res.sendSuccess({ data: null });
  };

  updateValue = async (req: Request, res: Response) => {
    const { attributeId, valueId } = req.validatedParams;
    const updatedValue = await this.variantAttributeService.update(attributeId, valueId, req.validatedBody);
    return res.sendSuccess({ data: updatedValue });
  };
}
