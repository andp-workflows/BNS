import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { BatchesService } from './batches.service';
import { BatchRepository } from '../repositories/batch.repository';
import { ProductsService } from '../../products/services/products.service';

describe('BatchesService', () => {
  let service: BatchesService;

  const batchRepository = {
    findBatchById: jest.fn(),
    createBatchProduction: jest.fn(),
    packBatchProduction: jest.fn(),
    findBatchProductions: jest.fn(),
    getBatchStockSummary: jest.fn(),
    getProductStockSummary: jest.fn(),
    findProductById: jest.fn(),
    findUserById: jest.fn(),
    createBatch: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BatchesService,
        {
          provide: BatchRepository,
          useValue: batchRepository,
        },
        {
          provide: ProductsService,
          useValue: { assertActiveProduct: jest.fn().mockResolvedValue({}) },
        },
      ],
    }).compile();

    service = module.get<BatchesService>(BatchesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createBatch', () => {
    const validBatchData = {
      productId: 'product-1',
      batchNumber: 'BATCH-001',
      expiryDate: '2027-12-31',
      plannedQuantity: 100,
      batchOwnerId: 'user-1',
    };

    beforeEach(() => {
      batchRepository.findProductById.mockResolvedValue({
        id: 'product-1',
      });
      batchRepository.findUserById.mockResolvedValue({
        id: 'user-1',
      });
      batchRepository.createBatch.mockResolvedValue({
        id: 'batch-1',
        ...validBatchData,
        currentQuantity: 100,
      });
    });

    it('should create a batch when product and owner exist', async () => {
      await service.createBatch(validBatchData);

      expect(batchRepository.createBatch).toHaveBeenCalledWith({
        productId: 'product-1',
        batchNumber: 'BATCH-001',
        expiryDate: new Date('2027-12-31'),
        plannedQuantity: 100,
        currentQuantity: 0,
        batchOwnerId: 'user-1',
      });
    });

    it('should reject when product does not exist', async () => {
      batchRepository.findProductById.mockResolvedValue(null);

      await expect(service.createBatch(validBatchData)).rejects.toThrow(
        NotFoundException,
      );

      expect(batchRepository.createBatch).not.toHaveBeenCalled();
    });

    it('should reject when batch owner does not exist', async () => {
      batchRepository.findUserById.mockResolvedValue(null);

      await expect(service.createBatch(validBatchData)).rejects.toThrow(
        NotFoundException,
      );

      expect(batchRepository.createBatch).not.toHaveBeenCalled();
    });
  });

  describe('createBatchProduction', () => {
    it('should reject zero manufactured quantity', async () => {
      await expect(
        service.createBatchProduction('batch-1', {
          manufacturedQuantity: 0,
        }),
      ).rejects.toThrow(BadRequestException);

      expect(batchRepository.createBatchProduction).not.toHaveBeenCalled();
    });

    it('should reject negative manufactured quantity', async () => {
      await expect(
        service.createBatchProduction('batch-1', {
          manufacturedQuantity: -5,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject a missing batch', async () => {
      batchRepository.findBatchById.mockResolvedValue(null);

      await expect(
        service.createBatchProduction('missing-batch', {
          manufacturedQuantity: 10,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should create a production record for a valid batch', async () => {
      batchRepository.findBatchById.mockResolvedValue({ id: 'batch-1' });

      const production = {
        id: 'production-1',
        batchId: 'batch-1',
        manufacturedQuantity: 100,
        packedQuantity: 0,
        notes: 'First production run',
      };

      batchRepository.createBatchProduction.mockResolvedValue(production);

      await expect(
        service.createBatchProduction('batch-1', {
          manufacturedQuantity: 100,
          notes: 'First production run',
        }),
      ).resolves.toEqual(production);

      expect(batchRepository.createBatchProduction).toHaveBeenCalledWith({
        batchId: 'batch-1',
        manufacturedQuantity: 100,
        notes: 'First production run',
      });
    });
  });

  describe('packBatchProduction', () => {
    it('should reject zero packed quantity', async () => {
      await expect(
        service.packBatchProduction('batch-1', 'production-1', 0, 'user-1'),
      ).rejects.toThrow(BadRequestException);

      expect(batchRepository.packBatchProduction).not.toHaveBeenCalled();
    });

    it('should reject negative packed quantity', async () => {
      await expect(
        service.packBatchProduction('batch-1', 'production-1', -2, 'user-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject packing for a missing batch', async () => {
      batchRepository.findBatchById.mockResolvedValue(null);

      await expect(
        service.packBatchProduction(
          'missing-batch',
          'production-1',
          10,
          'user-1',
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should delegate valid packing to the repository', async () => {
      batchRepository.findBatchById.mockResolvedValue({ id: 'batch-1' });

      const result = {
        id: 'production-1',
        batchId: 'batch-1',
        manufacturedQuantity: 100,
        packedQuantity: 20,
      };

      batchRepository.packBatchProduction.mockResolvedValue(result);

      batchRepository.findUserById.mockResolvedValue({
        id: 'user-1',
        isActive: true,
      });

      await expect(
        service.packBatchProduction('batch-1', 'production-1', 20, 'user-1'),
      ).resolves.toEqual(result);

      expect(batchRepository.packBatchProduction).toHaveBeenCalledWith({
        batchId: 'batch-1',
        productionId: 'production-1',
        packedQuantity: 20,
        userId: 'user-1',
      });
    });
  });

  describe('getProductStockSummary', () => {
    it('should return product-wise stock summary', async () => {
      const products = [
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

      batchRepository.getProductStockSummary.mockResolvedValue(products);

      const result = await service.getProductStockSummary();

      expect(result).toHaveLength(1);
      expect(result[0].productName).toBe('Neem Soap');
      expect(result[0].totalStock).toBe(100);
      expect(result[0].saleableStock).toBe(100);
    });

    it('should calculate total stock across multiple batches', async () => {
      const products = [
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
            {
              id: 'batch-2',
              batchNumber: 'BATCH-002',
              expiryDate: new Date('2027-12-31'),
              currentQuantity: 50,
            },
          ],
        },
      ];

      batchRepository.getProductStockSummary.mockResolvedValue(products);

      const result = await service.getProductStockSummary();

      expect(result[0].totalStock).toBe(150);
      expect(result[0].saleableStock).toBe(150);
    });

    it('should exclude expired batch stock from saleable stock', async () => {
      const products = [
        {
          id: 'product-1',
          productName: 'Neem Soap',
          variantOrSize: '100g',
          isActive: true,
          batches: [
            {
              id: 'batch-1',
              batchNumber: 'EXPIRED-001',
              expiryDate: new Date('2020-01-01'),
              currentQuantity: 40,
            },
            {
              id: 'batch-2',
              batchNumber: 'VALID-001',
              expiryDate: new Date('2027-12-31'),
              currentQuantity: 60,
            },
          ],
        },
      ];

      batchRepository.getProductStockSummary.mockResolvedValue(products);

      const result = await service.getProductStockSummary();

      expect(result[0].totalStock).toBe(100);
      expect(result[0].saleableStock).toBe(60);
      expect(result[0].batches[0].isExpired).toBe(true);
      expect(result[0].batches[0].saleableStock).toBe(0);
      expect(result[0].batches[1].isExpired).toBe(false);
      expect(result[0].batches[1].saleableStock).toBe(60);
    });

    it('should return zero stock for products without batches', async () => {
      const products = [
        {
          id: 'product-2',
          productName: 'Aloe Vera Soap',
          variantOrSize: '100g',
          isActive: true,
          batches: [],
        },
      ];

      batchRepository.getProductStockSummary.mockResolvedValue(products);

      const result = await service.getProductStockSummary();

      expect(result[0].totalStock).toBe(0);
      expect(result[0].saleableStock).toBe(0);
      expect(result[0].batches).toEqual([]);
    });

    it('should include inactive products in the summary', async () => {
      const products = [
        {
          id: 'product-3',
          productName: 'Inactive Product',
          variantOrSize: '100g',
          isActive: false,
          batches: [],
        },
      ];

      batchRepository.getProductStockSummary.mockResolvedValue(products);

      const result = await service.getProductStockSummary();

      expect(result[0].isActive).toBe(false);
    });

    it('should return an empty array when no products exist', async () => {
      batchRepository.getProductStockSummary.mockResolvedValue([]);

      await expect(service.getProductStockSummary()).resolves.toEqual([]);
    });
  });
});
