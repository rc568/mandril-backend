import type { Request, Response } from 'express';
import { requireAuth } from '@/shared/auth';
import type { VariantAttributeService } from './variant-attribute.service';

export class VariantAttributeController {
  constructor(private readonly variantAttributeService: VariantAttributeService) {}

  getAttributes = async (req: Request, res: Response) => {
    const attributes = await this.variantAttributeService.getAll(req.validatedQuery);
    res.sendSuccess({ data: attributes });
  };

  getAttributeById = async (req: Request, res: Response) => {
    const { id } = req.validatedParams;
    const attribute = await this.variantAttributeService.getById(id);
    res.sendSuccess({ data: attribute });
  };

  createAttribute = async (req: Request, res: Response) => {
    requireAuth(req);
    const attributeCreated = await this.variantAttributeService.create(req.validatedBody, req.user.id);
    res.sendSuccess({ data: attributeCreated, statusCode: 201 });
  };

  deleteAttribute = async (req: Request, res: Response) => {
    const { id } = req.validatedParams;
    await this.variantAttributeService.delete(id);
    return res.sendSuccess({ data: null });
  };

  updateAttribute = async (req: Request, res: Response) => {
    const { id } = req.validatedParams;
    const updatedAttribute = await this.variantAttributeService.update(id, req.validatedBody);
    return res.sendSuccess({ data: updatedAttribute });
  };
}
