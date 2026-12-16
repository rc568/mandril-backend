import type { Request, Response } from 'express';
import { requireAuth } from '@/shared/auth';
import { CustomError, errorMessages } from '@/shared/domain';
import type { ProductService } from './product.service';
import type { ProductImageService } from './product-image.service';

export class ProductController {
  constructor(
    private readonly productService: ProductService,
    private readonly productImageService: ProductImageService,
  ) {}

  uploadImage = async (req: Request, res: Response) => {
    requireAuth(req);
    const { id, variantId } = req.validatedParams;
    if (!req.file) throw CustomError.badRequest(errorMessages.product.imageRequired);
    const image = await this.productImageService.upload(id, variantId, req.file.buffer, req.user.id);
    return res.sendSuccess({ data: image, statusCode: 201 });
  };

  organizeImages = async (req: Request, res: Response) => {
    requireAuth(req);
    const { id, variantId } = req.validatedParams;
    const images = await this.productImageService.organize(id, variantId, req.validatedBody);
    return res.sendSuccess({ data: images });
  };

  deleteImage = async (req: Request, res: Response) => {
    requireAuth(req);
    const { id, variantId, imageId } = req.validatedParams;
    await this.productImageService.delete(id, variantId, imageId);
    return res.sendSuccess({ data: null });
  };

  getProducts = async (req: Request, res: Response) => {
    const products = await this.productService.getAll(req.validatedQuery);
    return res.sendSuccess({ data: products });
  };

  getSearchProductVariants = async (req: Request, res: Response) => {
    const products = await this.productService.getSearchProductVariants(req.validatedQuery);
    return res.sendSuccess({ data: products });
  };

  getProductBySlug = async (req: Request, res: Response) => {
    const { identifier } = req.validatedParams;
    const product = await this.productService.getByIdentifier(identifier);
    res.sendSuccess({ data: product });
  };

  createProduct = async (req: Request, res: Response) => {
    requireAuth(req);
    const product = await this.productService.create(req.validatedBody, req.user.id);
    return res.sendSuccess({ data: product });
  };

  updateProduct = async (req: Request, res: Response) => {
    requireAuth(req);
    const { id } = req.validatedParams;
    const updateProduct = await this.productService.update(id, req.validatedBody, req.user.id);
    return res.sendSuccess({ data: updateProduct });
  };

  sofDeleteVariantProduct = async (req: Request, res: Response) => {
    requireAuth(req);
    const { id, variantId } = req.validatedParams;
    await this.productService.softDeleteVariant(id, variantId, req.user.id);
    return res.sendSuccess({ data: null });
  };

  softDeleteProduct = async (req: Request, res: Response) => {
    requireAuth(req);
    const { id } = req.validatedParams;
    await this.productService.softDelete(id, req.user.id);
    return res.sendSuccess({ data: null });
  };
}
