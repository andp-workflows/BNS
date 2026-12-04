import { Test, TestingModule } from '@nestjs/testing';
import { BatchesController } from './batches.controller';
import { BatchesService } from '../services/batches.service';

describe('BatchesController', () => {
  let controller: BatchesController;

  const batchesService = {
    createBatch: jest.fn(),
    findAllBatches: jest.fn(),
    findBatchById: jest.fn(),
    updateBatch: jest.fn(),
    createBatchProduction: jest.fn(),
    packBatchProduction: jest.fn(),
    findBatchProductions: jest.fn(),
    getBatchStockSummary: jest.fn(),
    getProductStockSummary: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [BatchesController],
      providers: [
        {
          provide: BatchesService,
          useValue: batchesService,
        },
      ],
    }).compile();

    controller = module.get<BatchesController>(BatchesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should return product-wise stock summary', async () => {
    const expected = [
      {
        productId: 'product-1',
        productName: 'Neem Soap',
        variantOrSize: '100g',
        isActive: true,
        totalStock: 100,
        saleableStock: 100,
        batches: [],
      },
    ];

    batchesService.getProductStockSummary.mockResolvedValue(expected);

    await expect(controller.getProductStockSummary()).resolves.toEqual(
      expected,
    );

    expect(batchesService.getProductStockSummary).toHaveBeenCalledTimes(1);
  });
});
