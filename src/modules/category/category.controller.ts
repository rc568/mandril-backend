import type { Request, Response } from 'express';
import { requireAuth } from '@/shared/auth';
import type { CategoryService } from './category.service';

export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  getCategories = async (req: Request, res: Response) => {
    const categories = await this.categoryService.getAll(req.validatedQuery);
    res.sendSuccess({ data: categories });
  };

  getCategoryById = async (req: Request, res: Response) => {
    const { id } = req.validatedParams;
    const category = await this.categoryService.getById(id);
    res.sendSuccess({ data: category });
  };

  createCategory = async (req: Request, res: Response) => {
    requireAuth(req);
    const categoryCreated = await this.categoryService.create(req.validatedBody, req.user.id);
    res.sendSuccess({
      data: categoryCreated,
      statusCode: 201,
    });
  };

  softDeleteCategory = async (req: Request, res: Response) => {
    requireAuth(req);
    const { id } = req.validatedParams;
    const { force } = req.validatedQuery;
    await this.categoryService.softDelete(id, force, req.user.id);
    return res.sendSuccess({ data: null });
  };

  updateCategory = async (req: Request, res: Response) => {
    requireAuth(req);
    const { id } = req.validatedParams;
    const updatedCategory = await this.categoryService.update(id, req.validatedBody, req.user.id);
    return res.sendSuccess({ data: updatedCategory });
  };
}
