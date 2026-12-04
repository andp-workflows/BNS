import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { FarmerMarketRepository } from '../repositories/farmer-market.repository';
import { FarmerMarketService } from './farmer-market.service';
import { FarmerMarketMovementType } from '@prisma/client';
import { CreateFarmerMarketMovementDto } from '../dto/create-farmer-market-movement.dto';
import { ProductsService } from '../../products/services/products.service';

describe('FarmerMarketService', () => {
  let service: FarmerMarketService;

  const repository = {
    findMarketDayById: jest.fn(),
    findProductById: jest.fn(),
    findBatchById: jest.fn(),
    createMarketStock: jest.fn(),
    createFarmerMarketMovement: jest.fn(),
    findMarketDayByDateAndVenue: jest.fn(),
    updateMarketDayVenue: jest.fn(),
  };

  const marketDay = {
    id: 'market-day-1',
    status: 'DRAFT',
  };

  const product = {
    id: 'product-1',
  };

  const batch = {
    id: 'batch-1',
    productId: 'product-1',
    currentQuantity: 50,
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FarmerMarketService,
        {
          provide: FarmerMarketRepository,
          useValue: repository,
        },
        {
          provide: ProductsService,
          useValue: { assertActiveProduct: jest.fn().mockResolvedValue({}) },
        },
      ],
    }).compile();

    service = module.get<FarmerMarketService>(FarmerMarketService);

    repository.findMarketDayById.mockResolvedValue(marketDay);
    repository.findProductById.mockResolvedValue(product);
    repository.findBatchById.mockResolvedValue(batch);
    repository.createMarketStock.mockResolvedValue({
      id: 'market-stock-1',
    });

    repository.createFarmerMarketMovement.mockResolvedValue({
      id: 'movement-1',
      movementType: 'GIFT',
      quantity: 2,
    });

    repository.createFarmerMarketMovement.mockResolvedValue({
      id: 'movement-1',
      movementType: 'GIFT',
      quantity: 2,
    });
  });

  describe('updateMarketDayVenue', () => {
    const day = {
      id: 'd1',
      status: 'LOCKED',
      venue: 'Old',
      marketDate: new Date('2031-05-01'),
    };

    it('changes the venue of a LOCKED day with the old value audited', async () => {
      repository.findMarketDayById.mockResolvedValue(day);
      repository.findMarketDayByDateAndVenue.mockResolvedValue(null);
      repository.updateMarketDayVenue.mockResolvedValue({
        ...day,
        venue: 'New',
      });
      await expect(
        service.updateMarketDayVenue('d1', 'New', 'owner-1'),
      ).resolves.toMatchObject({ venue: 'New' });
      expect(repository.updateMarketDayVenue).toHaveBeenCalledWith(
        'd1',
        'New',
        { actorId: 'owner-1', from: 'Old' },
      );
    });

    it('rejects a CLOSED day with 409', async () => {
      repository.findMarketDayById.mockResolvedValue({
        ...day,
        status: 'CLOSED',
      });
      await expect(
        service.updateMarketDayVenue('d1', 'New', 'owner-1'),
      ).rejects.toThrow(ConflictException);
      expect(repository.updateMarketDayVenue).not.toHaveBeenCalled();
    });

    it('rejects a duplicate date + venue with 409', async () => {
      repository.findMarketDayById.mockResolvedValue(day);
      repository.findMarketDayByDateAndVenue.mockResolvedValue({ id: 'd2' });
      await expect(
        service.updateMarketDayVenue('d1', 'New', 'owner-1'),
      ).rejects.toThrow(ConflictException);
      expect(repository.updateMarketDayVenue).not.toHaveBeenCalled();
    });
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should create market stock successfully', async () => {
    await service.createMarketStock(
      'market-day-1',
      'product-1',
      'batch-1',
      10,
      'user-1',
    );

    expect(repository.createMarketStock).toHaveBeenCalledWith({
      marketDayId: 'market-day-1',
      productId: 'product-1',
      batchId: 'batch-1',
      quantitySent: 10,
      userId: 'user-1',
    });
  });

  it('should reject when market day does not exist', async () => {
    repository.findMarketDayById.mockResolvedValue(null);

    await expect(
      service.createMarketStock(
        'market-day-1',
        'product-1',
        'batch-1',
        10,
        'user-1',
      ),
    ).rejects.toThrow(NotFoundException);

    expect(repository.createMarketStock).not.toHaveBeenCalled();
  });

  it('should reject stock creation for a closed market day', async () => {
    // TASK-06 F3: extra stock may be carried after the lock, never after the close.
    repository.findMarketDayById.mockResolvedValue({
      ...marketDay,
      status: 'CLOSED',
    });

    await expect(
      service.createMarketStock(
        'market-day-1',
        'product-1',
        'batch-1',
        10,
        'user-1',
      ),
    ).rejects.toThrow(ConflictException);

    expect(repository.createMarketStock).not.toHaveBeenCalled();
  });

  it('should reject when product does not exist', async () => {
    repository.findProductById.mockResolvedValue(null);

    await expect(
      service.createMarketStock(
        'market-day-1',
        'product-1',
        'batch-1',
        10,
        'user-1',
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('should reject when batch does not exist', async () => {
    repository.findBatchById.mockResolvedValue(null);

    await expect(
      service.createMarketStock(
        'market-day-1',
        'product-1',
        'batch-1',
        10,
        'user-1',
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('should reject when batch belongs to another product', async () => {
    repository.findBatchById.mockResolvedValue({
      ...batch,
      productId: 'another-product',
    });

    await expect(
      service.createMarketStock(
        'market-day-1',
        'product-1',
        'batch-1',
        10,
        'user-1',
      ),
    ).rejects.toThrow(ConflictException);

    expect(repository.createMarketStock).not.toHaveBeenCalled();
  });

  it('should reject when quantity exceeds available batch stock', async () => {
    await expect(
      service.createMarketStock(
        'market-day-1',
        'product-1',
        'batch-1',
        100,
        'user-1',
      ),
    ).rejects.toThrow(ConflictException);

    expect(repository.createMarketStock).not.toHaveBeenCalled();
  });

  it('should create farmer market movement successfully', async () => {
    repository.findMarketDayById.mockResolvedValue({
      ...marketDay,
      status: 'LOCKED',
    });

    const dto: CreateFarmerMarketMovementDto = {
      marketDayId: 'market-day-1',
      productId: 'product-1',
      batchId: 'batch-1',
      movementType: FarmerMarketMovementType.GIFT,
      quantity: 2,
      note: 'Gift to customer',
    };

    await service.createFarmerMarketMovement(dto, 'user-1');

    expect(repository.createFarmerMarketMovement).toHaveBeenCalledWith({
      marketDayId: 'market-day-1',
      productId: 'product-1',
      batchId: 'batch-1',
      movementType: FarmerMarketMovementType.GIFT,
      quantity: 2,
      userId: 'user-1',
      note: 'Gift to customer',
    });
  });

  it('should reject movement when market day does not exist', async () => {
    repository.findMarketDayById.mockResolvedValue(null);

    const dto = {
      marketDayId: 'market-day-1',
      productId: 'product-1',
      batchId: 'batch-1',
      movementType: FarmerMarketMovementType.GIFT,
      quantity: 2,
    };

    await expect(
      service.createFarmerMarketMovement(dto, 'user-1'),
    ).rejects.toThrow(NotFoundException);

    expect(repository.createFarmerMarketMovement).not.toHaveBeenCalled();
  });

  it('should reject movement when market day is not locked', async () => {
    const dto = {
      marketDayId: 'market-day-1',
      productId: 'product-1',
      batchId: 'batch-1',
      movementType: FarmerMarketMovementType.GIFT,
      quantity: 2,
    };

    await expect(
      service.createFarmerMarketMovement(dto, 'user-1'),
    ).rejects.toThrow(ConflictException);

    expect(repository.createFarmerMarketMovement).not.toHaveBeenCalled();
  });

  it('should reject movement when product does not exist', async () => {
    repository.findMarketDayById.mockResolvedValue({
      ...marketDay,
      status: 'LOCKED',
    });
    repository.findProductById.mockResolvedValue(null);

    const dto = {
      marketDayId: 'market-day-1',
      productId: 'product-1',
      batchId: 'batch-1',
      movementType: FarmerMarketMovementType.GIFT,
      quantity: 2,
    };

    await expect(
      service.createFarmerMarketMovement(dto, 'user-1'),
    ).rejects.toThrow(NotFoundException);
  });

  it('should reject movement when batch does not exist', async () => {
    repository.findMarketDayById.mockResolvedValue({
      ...marketDay,
      status: 'LOCKED',
    });
    repository.findBatchById.mockResolvedValue(null);

    const dto = {
      marketDayId: 'market-day-1',
      productId: 'product-1',
      batchId: 'batch-1',
      movementType: FarmerMarketMovementType.GIFT,
      quantity: 2,
    };

    await expect(
      service.createFarmerMarketMovement(dto, 'user-1'),
    ).rejects.toThrow(NotFoundException);
  });

  it('should reject movement when batch belongs to another product', async () => {
    repository.findMarketDayById.mockResolvedValue({
      ...marketDay,
      status: 'LOCKED',
    });
    repository.findBatchById.mockResolvedValue({
      ...batch,
      productId: 'another-product',
    });

    const dto = {
      marketDayId: 'market-day-1',
      productId: 'product-1',
      batchId: 'batch-1',
      movementType: FarmerMarketMovementType.GIFT,
      quantity: 2,
    };

    await expect(
      service.createFarmerMarketMovement(dto, 'user-1'),
    ).rejects.toThrow(ConflictException);

    expect(repository.createFarmerMarketMovement).not.toHaveBeenCalled();
  });
});
