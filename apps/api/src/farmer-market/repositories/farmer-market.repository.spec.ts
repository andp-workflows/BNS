import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { PrismaService } from '../../prisma/prisma.service';
import { FarmerMarketRepository } from './farmer-market.repository';

// The shared-stock rule has its own tests on a real database (task27.e2e.spec.ts, A-RES).
jest.mock('../../common/shared-stock', () => ({
  ...jest.requireActual<object>('../../common/shared-stock'),
  lockProducts: jest.fn(),
  withSharedStock: (_tx: unknown, _wanted: unknown, change: () => unknown) =>
    change(),
}));

describe('FarmerMarketRepository', () => {
  let repository: FarmerMarketRepository;

  const prisma = {
    $transaction: jest.fn(),
  };

  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    product: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ productName: 'Test Oil', variantOrSize: '25g' }),
    },
    batch: {
      findFirst: jest.fn(),
      aggregate: jest.fn().mockResolvedValue({ _sum: { currentQuantity: 9 } }),
      updateMany: jest.fn(),
      findUnique: jest.fn().mockResolvedValue({ batchNumber: 'B-1' }),
    },
    marketPickupPoint: { findFirst: jest.fn().mockResolvedValue(null) },
    marketStock: {
      create: jest.fn(),
      aggregate: jest.fn(),
    },
    stockMovement: {
      create: jest.fn(),
      groupBy: jest.fn(),
    },
    sale: {
      aggregate: jest.fn(),
    },
  };

  const stockData = {
    marketDayId: 'market-day-1',
    productId: 'product-1',
    batchId: 'batch-1',
    quantitySent: 5,
    userId: 'user-1',
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    prisma.$transaction.mockImplementation(
      (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FarmerMarketRepository,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    repository = module.get<FarmerMarketRepository>(FarmerMarketRepository);

    tx.batch.findFirst.mockResolvedValue({
      id: 'batch-1',
      expiryDate: new Date('2027-12-31T00:00:00.000Z'),
    });

    tx.batch.updateMany.mockResolvedValue({ count: 1 });

    tx.marketStock.create.mockResolvedValue({
      id: 'market-stock-1',
      ...stockData,
    });

    tx.stockMovement.create.mockResolvedValue({
      id: 'movement-1',
      movementType: 'OUT',
      quantity: 5,
      userId: 'user-1',
    });

    tx.stockMovement.groupBy.mockResolvedValue([]);

    tx.marketStock.aggregate.mockResolvedValue({
      _sum: {
        quantitySent: 20,
      },
    });
    tx.sale.aggregate.mockResolvedValue({
      _sum: {
        quantity: 5,
      },
    });
  });

  it('should be defined', () => {
    expect(repository).toBeDefined();
  });

  it('should create market stock and decrease batch quantity', async () => {
    await repository.createMarketStock(stockData);

    expect(tx.batch.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'batch-1',
        productId: 'product-1',
        currentQuantity: {
          gte: 5,
        },
      },
      data: {
        currentQuantity: {
          decrement: 5,
        },
      },
    });

    expect(tx.marketStock.create).toHaveBeenCalled();
  });

  it('should create OUT stock movement with employee ID', async () => {
    await repository.createMarketStock(stockData);

    expect(tx.stockMovement.create).toHaveBeenCalledWith({
      data: {
        batchId: 'batch-1',
        productId: 'product-1',
        userId: 'user-1',
        marketDayId: 'market-day-1',
        marketRouteId: null,
        movementType: 'OUT',
        quantity: 5,
        note: 'Stock sent to farmer market. Market Day ID: market-day-1',
      },
    });
  });

  it('should reject an invalid batch', async () => {
    tx.batch.findFirst.mockResolvedValue(null);

    await expect(repository.createMarketStock(stockData)).rejects.toThrow(
      BadRequestException,
    );

    expect(tx.batch.updateMany).not.toHaveBeenCalled();
    expect(tx.marketStock.create).not.toHaveBeenCalled();
  });

  it('should reject an expired batch', async () => {
    tx.batch.findFirst.mockResolvedValue({
      id: 'batch-1',
      expiryDate: new Date('2020-01-01T00:00:00.000Z'),
    });

    await expect(repository.createMarketStock(stockData)).rejects.toThrow(
      'Expired batches cannot be sent to farmer market',
    );

    expect(tx.batch.updateMany).not.toHaveBeenCalled();
    expect(tx.marketStock.create).not.toHaveBeenCalled();
  });

  it('should reject insufficient stock', async () => {
    tx.batch.updateMany.mockResolvedValue({ count: 0 });

    await expect(repository.createMarketStock(stockData)).rejects.toThrow(
      'Insufficient stock or batch is invalid',
    );

    expect(tx.marketStock.create).not.toHaveBeenCalled();
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
  });

  const movementData = {
    marketDayId: 'market-day-1',
    productId: 'product-1',
    batchId: 'batch-1',
    movementType: 'GIFT' as const,
    quantity: 2,
    userId: 'user-1',
    note: 'Gift to customer',
  };

  it('should create GIFT movement without decreasing warehouse stock', async () => {
    await repository.createFarmerMarketMovement(movementData);

    expect(tx.stockMovement.create).toHaveBeenCalledWith({
      data: {
        marketDayId: 'market-day-1',
        marketRouteId: null,
        productId: 'product-1',
        batchId: 'batch-1',
        userId: 'user-1',
        movementType: 'GIFT',
        quantity: 2,
        note: 'Gift to customer',
      },
    });

    expect(tx.batch.updateMany).not.toHaveBeenCalled();
  });

  it('should create SAMPLE movement without decreasing warehouse stock', async () => {
    await repository.createFarmerMarketMovement({
      ...movementData,
      movementType: 'SAMPLE',
    });

    expect(tx.stockMovement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          movementType: 'SAMPLE',
          quantity: 2,
        }) as unknown,
      }),
    );

    expect(tx.batch.updateMany).not.toHaveBeenCalled();
  });

  it('should create DAMAGE movement without decreasing warehouse stock', async () => {
    await repository.createFarmerMarketMovement({
      ...movementData,
      movementType: 'DAMAGED',
    });

    expect(tx.stockMovement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          movementType: 'DAMAGE',
          quantity: 2,
        }) as unknown,
      }),
    );

    expect(tx.batch.updateMany).not.toHaveBeenCalled();
  });

  it('should restore warehouse stock for RETURNED movement', async () => {
    await repository.createFarmerMarketMovement({
      ...movementData,
      movementType: 'RETURNED',
    });

    expect(tx.batch.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'batch-1',
        productId: 'product-1',
      },
      data: {
        currentQuantity: {
          increment: 2,
        },
      },
    });

    expect(tx.stockMovement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          movementType: 'RETURN',
          quantity: 2,
        }) as unknown,
      }),
    );
  });

  it('should reject movement quantity exceeding available market stock', async () => {
    await expect(
      repository.createFarmerMarketMovement({
        ...movementData,
        quantity: 16,
      }),
    ).rejects.toThrow('Only 15 left at this market for Test Oil 25g batch B-1');

    expect(tx.stockMovement.create).not.toHaveBeenCalled();
    expect(tx.batch.updateMany).not.toHaveBeenCalled();
  });

  it('should reject SOLD movement because sales are recorded through Sales module', async () => {
    await expect(
      repository.createFarmerMarketMovement({
        ...movementData,
        movementType: 'SOLD',
      }),
    ).rejects.toThrow(
      'Sold and pending payment movements must be recorded through Sales',
    );

    expect(tx.stockMovement.create).not.toHaveBeenCalled();
  });

  it('should reject PENDING_PAYMENT movement because payment is tracked through Sales', async () => {
    await expect(
      repository.createFarmerMarketMovement({
        ...movementData,
        movementType: 'PENDING_PAYMENT',
      }),
    ).rejects.toThrow(
      'Sold and pending payment movements must be recorded through Sales',
    );

    expect(tx.stockMovement.create).not.toHaveBeenCalled();
  });
});
