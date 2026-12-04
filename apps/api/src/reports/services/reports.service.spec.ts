import { NotFoundException } from '@nestjs/common';
import { ReportsRepository } from '../repositories/reports.repository';
import { ReportsService } from './reports.service';

describe('ReportsService - Day Close Report', () => {
  let service: ReportsService;

  let repository: {
    getDayCloseReport: jest.Mock;
    getMarketDayLines: jest.Mock;
  };

  beforeEach(() => {
    repository = {
      getDayCloseReport: jest.fn(),
      getMarketDayLines: jest.fn().mockResolvedValue([]),
    };

    service = new ReportsService(repository as unknown as ReportsRepository);
  });

  const mockMarketDay = {
    id: 'market-day-1',
    marketDate: new Date('2026-10-30'),
    status: 'CLOSED',

    marketStocks: [
      {
        productId: 'product-1',
        quantitySent: 20,
        product: {
          productName: 'Neem Soap',
          variantOrSize: '100g',
        },
      },
      {
        productId: 'product-2',
        quantitySent: 15,
        product: {
          productName: 'Aloe Vera Soap',
          variantOrSize: '100g',
        },
      },
    ],

    orders: [
      {
        id: 'order-1',
        sales: [
          {
            productId: 'product-1',
            quantity: 5,
            product: {
              productName: 'Neem Soap',
              variantOrSize: '100g',
            },
          },
          {
            productId: 'product-1',
            quantity: 3,
            product: {
              productName: 'Neem Soap',
              variantOrSize: '100g',
            },
          },
          {
            productId: 'product-2',
            quantity: 4,
            product: {
              productName: 'Aloe Vera Soap',
              variantOrSize: '100g',
            },
          },
        ],
      },
    ],
  };

  it('generates product-wise sent, sold and remaining quantities', async () => {
    repository.getDayCloseReport.mockResolvedValue(mockMarketDay);

    const report = await service.getDayCloseReport('market-day-1');

    expect(report.summary).toEqual({
      totalSent: 35,
      totalSold: 12,
      totalGift: 0,
      totalSample: 0,
      totalDamaged: 0,
      totalReturned: 0,
      remainingStock: 23,
      hasMismatch: false,
    });

    expect(report.products).toEqual([
      {
        productId: 'product-1',
        productName: 'Neem Soap',
        variantOrSize: '100g',
        quantitySent: 20,
        quantitySold: 8,
        quantityGift: 0,
        quantitySample: 0,
        quantityDamaged: 0,
        quantityReturned: 0,
        remainingStock: 12,
        hasMismatch: false,
      },
      {
        productId: 'product-2',
        productName: 'Aloe Vera Soap',
        variantOrSize: '100g',
        quantitySent: 15,
        quantitySold: 4,
        quantityGift: 0,
        quantitySample: 0,
        quantityDamaged: 0,
        quantityReturned: 0,
        remainingStock: 11,
        hasMismatch: false,
      },
    ]);
  });

  it('aggregates multiple stock entries for the same product', async () => {
    repository.getDayCloseReport.mockResolvedValue({
      ...mockMarketDay,
      marketStocks: [
        ...mockMarketDay.marketStocks,
        {
          productId: 'product-1',
          quantitySent: 10,
          product: {
            productName: 'Neem Soap',
            variantOrSize: '100g',
          },
        },
      ],
    });

    const report = await service.getDayCloseReport('market-day-1');

    expect(report.products[0].quantitySent).toBe(30);
    expect(report.products[0].hasMismatch).toBe(false);
  });

  it('includes sales even when no market stock entry exists', async () => {
    repository.getDayCloseReport.mockResolvedValue({
      ...mockMarketDay,
      marketStocks: [],
    });

    const report = await service.getDayCloseReport('market-day-1');

    expect(report.products).toHaveLength(2);
    expect(report.summary.totalSent).toBe(0);
    expect(report.summary.totalSold).toBe(12);
    expect(report.summary.hasMismatch).toBe(true);
  });

  it('throws NotFoundException when market day does not exist', async () => {
    repository.getDayCloseReport.mockResolvedValue(null);

    await expect(
      service.getDayCloseReport('missing-market-day'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('identifies negative remaining stock when sold quantity exceeds sent quantity', async () => {
    repository.getDayCloseReport.mockResolvedValue({
      ...mockMarketDay,
      marketStocks: [
        {
          productId: 'product-1',
          quantitySent: 5,
          product: {
            productName: 'Neem Soap',
            variantOrSize: '100g',
          },
        },
      ],
      orders: [
        {
          id: 'order-1',
          sales: [
            {
              productId: 'product-1',
              quantity: 8,
              product: {
                productName: 'Neem Soap',
                variantOrSize: '100g',
              },
            },
          ],
        },
      ],
    });

    const report = await service.getDayCloseReport('market-day-1');

    expect(report.products[0].remainingStock).toBe(-3);
    expect(report.products[0].remainingStock).toBeLessThan(0);
    expect(report.products[0].hasMismatch).toBe(true);
    expect(report.summary.hasMismatch).toBe(true);
  });

  it('subtracts GIFT quantity from remaining stock', async () => {
    repository.getDayCloseReport.mockResolvedValue({
      ...mockMarketDay,
      stockMovements: [
        {
          productId: 'product-1',
          movementType: 'GIFT',
          quantity: 2,
          product: {
            productName: 'Neem Soap',
            variantOrSize: '100g',
          },
        },
      ],
    });

    const report = await service.getDayCloseReport('market-day-1');

    expect(report.products[0].quantityGift).toBe(2);
    expect(report.products[0].remainingStock).toBe(10);
    expect(report.summary.totalGift).toBe(2);
  });

  it('subtracts SAMPLE quantity from remaining stock', async () => {
    repository.getDayCloseReport.mockResolvedValue({
      ...mockMarketDay,
      stockMovements: [
        {
          productId: 'product-1',
          movementType: 'SAMPLE',
          quantity: 3,
          product: {
            productName: 'Neem Soap',
            variantOrSize: '100g',
          },
        },
      ],
    });

    const report = await service.getDayCloseReport('market-day-1');

    expect(report.products[0].quantitySample).toBe(3);
    expect(report.products[0].remainingStock).toBe(9);
    expect(report.summary.totalSample).toBe(3);
  });

  it('subtracts DAMAGE quantity from remaining stock', async () => {
    repository.getDayCloseReport.mockResolvedValue({
      ...mockMarketDay,
      stockMovements: [
        {
          productId: 'product-1',
          movementType: 'DAMAGE',
          quantity: 4,
          product: {
            productName: 'Neem Soap',
            variantOrSize: '100g',
          },
        },
      ],
    });

    const report = await service.getDayCloseReport('market-day-1');

    expect(report.products[0].quantityDamaged).toBe(4);
    expect(report.products[0].remainingStock).toBe(8);
    expect(report.summary.totalDamaged).toBe(4);
  });

  it('subtracts RETURN quantity from remaining market stock', async () => {
    repository.getDayCloseReport.mockResolvedValue({
      ...mockMarketDay,
      stockMovements: [
        {
          productId: 'product-1',
          movementType: 'RETURN',
          quantity: 5,
          product: {
            productName: 'Neem Soap',
            variantOrSize: '100g',
          },
        },
      ],
    });

    const report = await service.getDayCloseReport('market-day-1');

    expect(report.products[0].quantityReturned).toBe(5);
    expect(report.products[0].remainingStock).toBe(7);
    expect(report.summary.totalReturned).toBe(5);
  });

  it('calculates remaining stock correctly with all special movements combined', async () => {
    repository.getDayCloseReport.mockResolvedValue({
      ...mockMarketDay,
      marketStocks: [
        {
          productId: 'product-1',
          quantitySent: 20,
          product: {
            productName: 'Neem Soap',
            variantOrSize: '100g',
          },
        },
      ],
      orders: [
        {
          id: 'order-1',
          sales: [
            {
              productId: 'product-1',
              quantity: 8,
              product: {
                productName: 'Neem Soap',
                variantOrSize: '100g',
              },
            },
          ],
        },
      ],
      stockMovements: [
        {
          productId: 'product-1',
          movementType: 'GIFT',
          quantity: 2,
          product: {
            productName: 'Neem Soap',
            variantOrSize: '100g',
          },
        },
        {
          productId: 'product-1',
          movementType: 'SAMPLE',
          quantity: 1,
          product: {
            productName: 'Neem Soap',
            variantOrSize: '100g',
          },
        },
        {
          productId: 'product-1',
          movementType: 'DAMAGE',
          quantity: 1,
          product: {
            productName: 'Neem Soap',
            variantOrSize: '100g',
          },
        },
        {
          productId: 'product-1',
          movementType: 'RETURN',
          quantity: 3,
          product: {
            productName: 'Neem Soap',
            variantOrSize: '100g',
          },
        },
      ],
    });

    const report = await service.getDayCloseReport('market-day-1');

    expect(report.products[0]).toMatchObject({
      productId: 'product-1',
      quantitySent: 20,
      quantitySold: 8,
      quantityGift: 2,
      quantitySample: 1,
      quantityDamaged: 1,
      quantityReturned: 3,
      remainingStock: 5,
      hasMismatch: false,
    });

    expect(report.summary).toMatchObject({
      totalSent: 20,
      totalSold: 8,
      totalGift: 2,
      totalSample: 1,
      totalDamaged: 1,
      totalReturned: 3,
      remainingStock: 5,
      hasMismatch: false,
    });
  });
});
