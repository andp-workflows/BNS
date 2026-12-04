import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { BatchRepository } from './batch.repository';
import { PrismaService } from '../../prisma/prisma.service';

describe('BatchRepository', () => {
  let repository: BatchRepository;

  const prisma = {
    batch: {
      findUnique: jest.fn(),
    },
    batchProduction: {
      create: jest.fn(),
    },
    product: {
      findMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const tx = {
    batchProduction: {
      create: jest.fn(),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
      findUnique: jest.fn(),
    },
    batch: {
      updateMany: jest.fn(),
      findUnique: jest.fn(),
    },
    stockMovement: {
      create: jest.fn(),
    },
    // TASK-10 R2: production and pack are now audited in the same transaction.
    auditLog: {
      create: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    prisma.$transaction.mockImplementation(
      (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BatchRepository,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    repository = module.get<BatchRepository>(BatchRepository);
  });

  it('should be defined', () => {
    expect(repository).toBeDefined();
  });

  describe('createBatchProduction', () => {
    it('should create a production record', async () => {
      const data = {
        batchId: 'batch-1',
        manufacturedQuantity: 100,
        notes: 'Production run',
      };

      const expected = {
        id: 'production-1',
        ...data,
        packedQuantity: 0,
      };

      tx.batchProduction.create.mockResolvedValue(expected);

      await expect(repository.createBatchProduction(data)).resolves.toEqual(
        expected,
      );

      expect(tx.batchProduction.create).toHaveBeenCalledWith({
        data,
      });
    });
  });

  describe('packBatchProduction', () => {
    const production = {
      id: 'production-1',
      batchId: 'batch-1',
      manufacturedQuantity: 100,
      packedQuantity: 20,
      batch: {
        id: 'batch-1',
        batchNumber: 'BATCH-001',
        productId: 'product-1',
        expiryDate: new Date('2027-12-31'),
      },
    };

    const request = {
      batchId: 'batch-1',
      productionId: 'production-1',
      packedQuantity: 30,
      userId: 'user-1',
    };

    it('should reject a production record belonging to another batch', async () => {
      tx.batchProduction.findFirst.mockResolvedValue(null);

      await expect(repository.packBatchProduction(request)).rejects.toThrow(
        BadRequestException,
      );

      expect(tx.batchProduction.updateMany).not.toHaveBeenCalled();
    });

    it('should reject packing beyond the remaining manufactured quantity', async () => {
      tx.batchProduction.findFirst.mockResolvedValue(production);

      await expect(
        repository.packBatchProduction({
          ...request,
          packedQuantity: 81,
        }),
      ).rejects.toThrow(BadRequestException);

      expect(tx.batchProduction.updateMany).not.toHaveBeenCalled();
    });

    it('should increment packed quantity when sufficient quantity remains', async () => {
      const updatedProduction = {
        ...production,
        packedQuantity: 50,
      };

      tx.batchProduction.findFirst.mockResolvedValue(production);
      tx.batchProduction.updateMany.mockResolvedValue({ count: 1 });
      tx.batchProduction.findUnique.mockResolvedValue(updatedProduction);
      tx.batch.updateMany.mockResolvedValue({ count: 1 });
      tx.batch.findUnique.mockResolvedValue({
        productId: 'product-1',
      });
      tx.stockMovement.create.mockResolvedValue({
        id: 'movement-1',
      });

      await expect(repository.packBatchProduction(request)).resolves.toEqual(
        updatedProduction,
      );

      expect(tx.batchProduction.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'production-1',
          batchId: 'batch-1',
          packedQuantity: production.packedQuantity,
        },
        data: {
          packedQuantity: {
            increment: 30,
          },
        },
      });
    });

    it('should reject a concurrent packing update conflict', async () => {
      tx.batchProduction.findFirst.mockResolvedValue(production);
      tx.batchProduction.updateMany.mockResolvedValue({ count: 0 });

      await expect(repository.packBatchProduction(request)).rejects.toThrow(
        ConflictException,
      );

      expect(tx.batchProduction.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('getProductStockSummary', () => {
    it('should return products with their batch details', async () => {
      const expected = [
        {
          id: 'product-1',
          productName: 'Neem Soap',
          variantOrSize: '100g',
          isActive: true,
          batches: [
            {
              id: 'batch-1',
              batchNumber: 'BATCH-001',
              expiryDate: new Date('2027-12-31'),
              currentQuantity: 100,
            },
          ],
        },
      ];

      prisma.product.findMany.mockResolvedValue(expected);

      await expect(repository.getProductStockSummary()).resolves.toEqual(
        expected,
      );

      expect(prisma.product.findMany).toHaveBeenCalledWith({
        orderBy: {
          productName: 'asc',
        },
        select: {
          id: true,
          productName: true,
          variantOrSize: true,
          isActive: true,
          batches: {
            orderBy: {
              createdAt: 'desc',
            },
            select: {
              id: true,
              batchNumber: true,
              expiryDate: true,
              currentQuantity: true,
            },
          },
        },
      });
    });

    it('should return products with empty batches', async () => {
      const expected = [
        {
          id: 'product-2',
          productName: 'Aloe Vera Soap',
          variantOrSize: '100g',
          isActive: true,
          batches: [],
        },
      ];

      prisma.product.findMany.mockResolvedValue(expected);

      await expect(repository.getProductStockSummary()).resolves.toEqual(
        expected,
      );
    });

    it('should include inactive products in the stock summary', async () => {
      const expected = [
        {
          id: 'product-3',
          productName: 'Inactive Product',
          variantOrSize: '100g',
          isActive: false,
          batches: [],
        },
      ];

      prisma.product.findMany.mockResolvedValue(expected);

      await expect(repository.getProductStockSummary()).resolves.toEqual(
        expected,
      );
    });
  });
});
