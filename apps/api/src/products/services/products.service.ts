import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PackUnit, Prisma, ProductApproval } from '@prisma/client';

import { CreateProductDto } from '../dto/create-product.dto';
import { ListProductsQueryDto } from '../dto/list-products-query.dto';
import { UpdateProductDto } from '../dto/update-product.dto';
import { normalizeProductKey } from '../product-key';
import { ProductRepository } from '../repositories/product.repository';

interface ProductState {
  isActive: boolean;
  isWebsiteAvailable: boolean;
  approvalStatus: ProductApproval;
  packWeightValue: number | null;
  packWeightUnit: PackUnit | null;
}

/**
 * Product master rules shared by create and update.
 * - pack weight value and unit come together
 * - website only when active AND approved
 * - deactivating forces website off
 */
export function applyProductRules(
  state: ProductState,
  requested: { isActive?: boolean; isWebsiteAvailable?: boolean },
): ProductState {
  const next = { ...state };

  if ((next.packWeightValue === null) !== (next.packWeightUnit === null)) {
    throw new BadRequestException(
      'packWeightValue and packWeightUnit must be given together',
    );
  }

  if (requested.isActive === false && requested.isWebsiteAvailable !== true) {
    next.isWebsiteAvailable = false;
  }

  if (
    next.isWebsiteAvailable &&
    (!next.isActive || next.approvalStatus !== ProductApproval.APPROVED)
  ) {
    throw new BadRequestException(
      'A product can be on the website only when it is active and APPROVED',
    );
  }

  return next;
}

@Injectable()
export class ProductsService {
  constructor(private readonly productRepository: ProductRepository) {}

  private conflict(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      const target = JSON.stringify(error.meta?.target ?? '');
      throw new ConflictException(
        target.includes('sku')
          ? 'A product with this SKU already exists'
          : 'A product with this name and variant/size already exists',
      );
    }
    throw error;
  }

  async createProduct(dto: CreateProductDto, actorId?: string) {
    const state = applyProductRules(
      {
        isActive: dto.isActive ?? true,
        isWebsiteAvailable: dto.isWebsiteAvailable ?? false,
        approvalStatus: dto.approvalStatus ?? ProductApproval.PROVISIONAL,
        packWeightValue: dto.packWeightValue ?? null,
        packWeightUnit: dto.packWeightUnit ?? null,
      },
      dto,
    );

    try {
      return await this.productRepository.createProduct(
        {
          sku: dto.sku,
          productName: dto.productName,
          variantOrSize: dto.variantOrSize,
          normalizedKey: normalizeProductKey(
            dto.productName,
            dto.variantOrSize,
          ),
          sellingPrice: dto.sellingPrice,
          category: dto.category ?? null,
          description: dto.description ?? null,
          ingredients: dto.ingredients ?? null,
          howToUse: dto.howToUse ?? null,
          ...state,
        },
        actorId,
      );
    } catch (error) {
      this.conflict(error);
    }
  }

  async findAllProducts(query: ListProductsQueryDto = {}) {
    return this.productRepository.findAllProducts(query);
  }

  async findProductById(id: string) {
    const product = await this.productRepository.findProductById(id);

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return product;
  }

  /** Throws 404 when missing and 400 when inactive. Returns the product. */
  async assertActiveProduct(id: string) {
    const product = await this.productRepository.findProductById(id);
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    if (!product.isActive) {
      throw new BadRequestException(
        `Product "${product.productName} ${product.variantOrSize}" (${product.sku}) is inactive`,
      );
    }
    return product;
  }

  async updateProduct(id: string, dto: UpdateProductDto, actorId?: string) {
    const product = await this.productRepository.findProductById(id);

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const state = applyProductRules(
      {
        isActive: dto.isActive ?? product.isActive,
        isWebsiteAvailable:
          dto.isWebsiteAvailable ?? product.isWebsiteAvailable,
        approvalStatus: dto.approvalStatus ?? product.approvalStatus,
        packWeightValue:
          dto.packWeightValue ??
          (product.packWeightValue === null
            ? null
            : Number(product.packWeightValue)),
        packWeightUnit: dto.packWeightUnit ?? product.packWeightUnit,
      },
      dto,
    );

    const productName = dto.productName ?? product.productName;
    const variantOrSize = dto.variantOrSize ?? product.variantOrSize;

    try {
      return await this.productRepository.updateProduct(
        id,
        {
          sku: dto.sku,
          productName: dto.productName,
          variantOrSize: dto.variantOrSize,
          normalizedKey: normalizeProductKey(productName, variantOrSize),
          sellingPrice: dto.sellingPrice,
          category: dto.category,
          description: dto.description,
          ingredients: dto.ingredients,
          howToUse: dto.howToUse,
          ...state,
        },
        actorId,
      );
    } catch (error) {
      this.conflict(error);
    }
  }
}
