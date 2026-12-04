import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PaymentMode, SalePaymentStatus, SaleSource } from '@prisma/client';
import { SalesService } from './sales.service';
import { SalesRepository } from '../repositories/sales.repository';

describe('SalesService - Payment Clearance and Reports', () => {
  let service: SalesService;
  let repository: {
    clearSalePayment: jest.Mock;
    getPaymentReport: jest.Mock;
    findProductById: jest.Mock;
    findFarmerMarketOrderById: jest.Mock;
    findBatchById: jest.Mock;
    create: jest.Mock;
  };

  beforeEach(() => {
    repository = {
      clearSalePayment: jest.fn(),
      getPaymentReport: jest.fn(),
      findProductById: jest.fn(),
      findFarmerMarketOrderById: jest.fn(),
      findBatchById: jest.fn(),
      create: jest.fn(),
    };

    service = new SalesService(repository as unknown as SalesRepository);
  });

  // Existing payment-clearance tests

  it('records a partial payment', async () => {
    const updatedSale = {
      id: 'sale-1',
      paymentStatus: 'PENDING',
      pendingAmount: 300,
    };

    repository.clearSalePayment.mockResolvedValue(updatedSale);

    await expect(
      service.clearPayment('sale-1', {
        amountReceived: 200,
        mode: PaymentMode.UPI,
      }),
    ).resolves.toEqual(updatedSale);

    expect(repository.clearSalePayment).toHaveBeenCalledWith(
      'sale-1',
      200,
      PaymentMode.UPI,
      undefined,
      undefined,
    );
  });

  it('records full payment', async () => {
    const updatedSale = {
      id: 'sale-1',
      paymentStatus: 'PAID',
      pendingAmount: 0,
    };

    repository.clearSalePayment.mockResolvedValue(updatedSale);

    await expect(
      service.clearPayment('sale-1', {
        amountReceived: 500,
        mode: PaymentMode.UPI,
      }),
    ).resolves.toEqual(updatedSale);
  });

  it('returns 404 when sale does not exist', async () => {
    repository.clearSalePayment.mockRejectedValue(new Error('SALE_NOT_FOUND'));

    await expect(
      service.clearPayment('missing-id', {
        amountReceived: 100,
        mode: PaymentMode.UPI,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  // TASK-08 P4: "already cleared" and "too much" are one conditional update → one 400.
  it('returns 400 when payment is already cleared', async () => {
    repository.clearSalePayment.mockRejectedValue(
      new Error('AMOUNT_EXCEEDS_PENDING'),
    );

    await expect(
      service.clearPayment('sale-1', {
        amountReceived: 100,
        mode: PaymentMode.UPI,
      }),
    ).rejects.toThrow('Amount exceeds pending or already cleared');
  });

  it('returns 400 when amount exceeds pending balance', async () => {
    repository.clearSalePayment.mockRejectedValue(
      new Error('AMOUNT_EXCEEDS_PENDING'),
    );

    await expect(
      service.clearPayment('sale-1', {
        amountReceived: 600,
        mode: PaymentMode.UPI,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  // Payment-report test data

  const mockTransactions = [
    {
      id: 'transaction-1',
      paymentDate: new Date('2026-10-27T10:00:00.000Z'),
      amount: 200,
      mode: PaymentMode.UPI,
      reference: 'UPI-001',
      sale: {
        id: 'sale-1',
        source: 'DIRECT',
        product: {
          productName: 'Neem Soap',
        },
        order: {
          customer: {
            customerName: 'Test Customer',
          },
        },
        farmerMarketOrder: null,
      },
    },
    {
      id: 'transaction-2',
      paymentDate: new Date('2026-10-27T11:00:00.000Z'),
      amount: 300,
      mode: PaymentMode.CASH,
      reference: 'CASH-001',
      sale: {
        id: 'sale-2',
        source: 'DIRECT',
        product: {
          productName: 'Aloe Vera Soap',
        },
        order: {
          customer: {
            customerName: 'Another Customer',
          },
        },
        farmerMarketOrder: null,
      },
    },
  ];

  it('generates a payment report with totals and transaction count', async () => {
    repository.getPaymentReport.mockResolvedValue(mockTransactions);

    const report = await service.getPaymentReport({});

    expect(report.transactionCount).toBe(2);
    expect(report.totalReceived).toBe(500);
    expect(report.transactions).toEqual(mockTransactions);
    expect(repository.getPaymentReport).toHaveBeenCalledWith({});
  });

  it('summarizes received payments by payment mode', async () => {
    repository.getPaymentReport.mockResolvedValue(mockTransactions);

    const report = await service.getPaymentReport({});

    expect(report.paymentModeSummary).toMatchObject({
      UPI: 200,
      CASH: 300,
    });
  });

  it('rejects a report when fromDate is later than toDate', async () => {
    await expect(
      service.getPaymentReport({
        fromDate: '2026-10-28',
        toDate: '2026-10-27',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(repository.getPaymentReport).not.toHaveBeenCalled();
  });

  it('exports the payment report as CSV with transaction details', async () => {
    repository.getPaymentReport.mockResolvedValue(mockTransactions);

    const csv = await service.exportPaymentReportCsv({});

    expect(csv).toContain('"Payment Date"');
    expect(csv).toContain('"Sale ID"');
    expect(csv).toContain('"Payment Mode"');
    expect(csv).toContain('"sale-1"');
    expect(csv).toContain('"Neem Soap"');
    expect(csv).toContain('"Test Customer"');
    expect(csv).toContain('"200.00"');
    expect(csv).toContain('"UPI"');
    expect(csv).toContain('"UPI-001"');
    expect(csv).toContain('"300.00"');
    expect(csv).toContain('"CASH"');
  });

  // Farmer Market sale validation tests

  const farmerMarketSaleDto = {
    source: SaleSource.FARMER_MARKET,
    farmerMarketOrderId: 'market-order-1',
    productId: 'product-1',
    batchId: 'batch-1',
    quantity: 2,
    paymentStatus: SalePaymentStatus.PAID,
    pendingAmount: 0,
  };

  it('rejects farmer market sale when batchId is missing', async () => {
    repository.findProductById.mockResolvedValue({
      id: 'product-1',
    });

    repository.findFarmerMarketOrderById.mockResolvedValue({
      id: 'market-order-1',
    });

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { batchId, ...dtoWithoutBatch } = farmerMarketSaleDto;

    await expect(service.create(dtoWithoutBatch)).rejects.toThrow(
      BadRequestException,
    );

    expect(repository.findBatchById).not.toHaveBeenCalled();
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('creates farmer market sale with a valid batch', async () => {
    repository.findProductById.mockResolvedValue({
      id: 'product-1',
    });

    repository.findFarmerMarketOrderById.mockResolvedValue({
      id: 'market-order-1',
    });

    repository.findBatchById.mockResolvedValue({
      id: 'batch-1',
      productId: 'product-1',
    });

    repository.create.mockResolvedValue({
      id: 'sale-1',
      source: SaleSource.FARMER_MARKET,
    });

    await expect(service.create(farmerMarketSaleDto)).resolves.toMatchObject({
      id: 'sale-1',
      source: SaleSource.FARMER_MARKET,
    });

    expect(repository.findBatchById).toHaveBeenCalledWith('batch-1');
    expect(repository.create).toHaveBeenCalled();
  });

  it('rejects farmer market sale when batch belongs to another product', async () => {
    repository.findProductById.mockResolvedValue({
      id: 'product-1',
    });

    repository.findFarmerMarketOrderById.mockResolvedValue({
      id: 'market-order-1',
    });

    repository.findBatchById.mockResolvedValue({
      id: 'batch-1',
      productId: 'another-product',
    });

    await expect(service.create(farmerMarketSaleDto)).rejects.toThrow(
      BadRequestException,
    );

    expect(repository.create).not.toHaveBeenCalled();
  });
});
