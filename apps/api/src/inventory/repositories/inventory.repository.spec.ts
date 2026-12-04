import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { StockMovementType } from '@prisma/client';

import { InventoryRepository } from './inventory.repository';
import { PrismaService } from '../../prisma/prisma.service';

describe('InventoryRepository', () => {
  let repository: InventoryRepository;

  const prisma = {
    $transaction: jest.fn(),
  };

  const tx = {
    batch: {
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
    stockMovement: {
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
        InventoryRepository,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    repository = module.get<InventoryRepository>(InventoryRepository);

    tx.batch.findFirst.mockResolvedValue({
      id: 'batch-1',
      expiryDate: new Date('2027-12-31T00:00:00.000Z'),
    });

    tx.batch.updateMany.mockResolvedValue({ count: 1 });

    tx.stockMovement.create.mockImplementation(({ data }) =>
      Promise.resolve({ id: 'movement-1', ...data }),
    );
  });

  it('should be defined', () => {
    expect(repository).toBeDefined();
  });

  it('should decrease stock for OUT movement', async () => {
    await repository.createStockMovement({
      batchId: 'batch-1',
      productId: 'product-1',
      userId: 'user-1',
      movementType: StockMovementType.OUT,
      quantity: 5,
    });

    expect(tx.batch.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'batch-1',
        productId: 'product-1',
        currentQuantity: { gte: 5 },
      },
      data: {
        currentQuantity: { decrement: 5 },
      },
    });
  });

  it('should increase stock for IN movement', async () => {
    await repository.createStockMovement({
      batchId: 'batch-1',
      productId: 'product-1',
      userId: 'user-1',
      movementType: StockMovementType.IN,
      quantity: 10,
    });

    expect(tx.batch.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'batch-1',
        productId: 'product-1',
      },
      data: {
        currentQuantity: { increment: 10 },
      },
    });
  });

  it('should reject stock decrease when stock is insufficient', async () => {
    tx.batch.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      repository.createStockMovement({
        batchId: 'batch-1',
        productId: 'product-1',
        userId: 'user-1',
        movementType: StockMovementType.OUT,
        quantity: 5,
      }),
    ).rejects.toThrow(BadRequestException);

    expect(tx.stockMovement.create).not.toHaveBeenCalled();
  });

  it('should reject an invalid batch', async () => {
    tx.batch.findFirst.mockResolvedValue(null);

    await expect(
      repository.createStockMovement({
        batchId: 'batch-1',
        productId: 'product-1',
        userId: 'user-1',
        movementType: StockMovementType.IN,
        quantity: 5,
      }),
    ).rejects.toThrow('Batch is invalid');

    expect(tx.batch.updateMany).not.toHaveBeenCalled();
  });

  it('should decrease stock for GIFT movement', async () => {
    await repository.createStockMovement({
      batchId: 'batch-1',
      productId: 'product-1',
      userId: 'user-1',
      movementType: StockMovementType.GIFT,
      quantity: 2,
    });

    expect(tx.batch.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'batch-1',
        productId: 'product-1',
        currentQuantity: { gte: 2 },
      },
      data: {
        currentQuantity: { decrement: 2 },
      },
    });
  });

  it('should decrease stock for SAMPLE movement', async () => {
    await repository.createStockMovement({
      batchId: 'batch-1',
      productId: 'product-1',
      userId: 'user-1',
      movementType: StockMovementType.SAMPLE,
      quantity: 3,
    });

    expect(tx.batch.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'batch-1',
        productId: 'product-1',
        currentQuantity: { gte: 3 },
      },
      data: {
        currentQuantity: { decrement: 3 },
      },
    });
  });

  it('should decrease stock for DAMAGE movement', async () => {
    await repository.createStockMovement({
      batchId: 'batch-1',
      productId: 'product-1',
      userId: 'user-1',
      movementType: StockMovementType.DAMAGE,
      quantity: 4,
    });

    expect(tx.batch.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'batch-1',
        productId: 'product-1',
        currentQuantity: { gte: 4 },
      },
      data: {
        currentQuantity: { decrement: 4 },
      },
    });
  });

  it('should increase stock for RETURN movement', async () => {
    await repository.createStockMovement({
      batchId: 'batch-1',
      productId: 'product-1',
      userId: 'user-1',
      movementType: StockMovementType.RETURN,
      quantity: 5,
    });

    expect(tx.batch.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'batch-1',
        productId: 'product-1',
      },
      data: {
        currentQuantity: { increment: 5 },
      },
    });
  });
});
