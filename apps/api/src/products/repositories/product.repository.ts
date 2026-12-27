import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';

const PRODUCT_AUDIT_FIELDS = [
  'sku',
  'productName',
  'variantOrSize',
  'category',
  'description',
  'ingredients',
  'howToUse',
  'packWeightValue',
  'packWeightUnit',
  'sellingPrice',
  'isActive',
  'isWebsiteAvailable',
  'approvalStatus',
];

@Injectable()
export class ProductRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createProduct(data: Prisma.ProductCreateInput, actorId?: string) {
    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({ data });
      await AuditService.record(
        tx,
        actorId,
        'product.create',
        'Product',
        product.id,
        null,
        product,
        PRODUCT_AUDIT_FIELDS,
      );
      return product;
    });
  }

  async findAllProducts(
    filter: {
      active?: boolean;
      website?: boolean;
      q?: string;
      category?: string;
    } = {},
  ) {
    const q = filter.q?.trim();
    const where: Prisma.ProductWhereInput = {
      ...(filter.active !== undefined ? { isActive: filter.active } : {}),
      ...(filter.website !== undefined
        ? { isWebsiteAvailable: filter.website }
        : {}),
      ...(filter.category
        ? { category: { equals: filter.category, mode: 'insensitive' } }
        : {}),
      ...(q
        ? {
            OR: [
              { productName: { contains: q, mode: 'insensitive' } },
              { variantOrSize: { contains: q, mode: 'insensitive' } },
              { sku: { contains: q, mode: 'insensitive' } },
              { category: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    return this.prisma.product.findMany({
      where,
      orderBy: [{ category: 'asc' }, { productName: 'asc' }, { sku: 'asc' }],
    });
  }

  async findProductById(id: string) {
    return this.prisma.product.findUnique({
      where: {
        id,
      },
    });
  }

  async updateProduct(
    id: string,
    data: Prisma.ProductUpdateInput,
    actorId?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.product.findUniqueOrThrow({ where: { id } });
      const product = await tx.product.update({ where: { id }, data });
      // Only changed fields are kept, so a price change reads old -> new.
      await AuditService.record(
        tx,
        actorId,
        'product.update',
        'Product',
        id,
        before,
        product,
        PRODUCT_AUDIT_FIELDS,
      );
      return product;
    });
  }
}
