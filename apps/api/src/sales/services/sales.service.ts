import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PaymentMode, SalePaymentStatus, SaleSource } from '@prisma/client';
import { CreateSaleDto } from '../dto/create-sale.dto';
import { SalesRepository } from '../repositories/sales.repository';
import { ClearSalePaymentDto } from '../dto/clear-sale-payment.dto';
import { PaymentReportQueryDto } from '../dto/payment-report-query.dto';

@Injectable()
export class SalesService {
  constructor(private readonly salesRepository: SalesRepository) {}

  async create(dto: CreateSaleDto) {
    let marketDayId: string | undefined;
    const product = await this.salesRepository.findProductById(dto.productId);

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    if (dto.source === SaleSource.DIRECT || dto.source === SaleSource.WEBSITE) {
      if (!dto.orderId) {
        throw new BadRequestException(
          'Order ID is required for direct or website sales',
        );
      }

      const order = await this.salesRepository.findOrderById(dto.orderId);

      if (!order) {
        throw new NotFoundException('Order not found');
      }

      // TASK-13 WP-A: a packed order already took its stock out at packing.
      if (await this.salesRepository.isOrderPacked(dto.orderId)) {
        throw new ConflictException(
          'This order was packed; its stock and sales were recorded at packing',
        );
      }
    }

    if (dto.source === SaleSource.FARMER_MARKET) {
      if (!dto.farmerMarketOrderId) {
        throw new BadRequestException(
          'Farmer market order ID is required for farmer market sales',
        );
      }

      const farmerMarketOrder =
        await this.salesRepository.findFarmerMarketOrderById(
          dto.farmerMarketOrderId,
        );

      if (!farmerMarketOrder) {
        throw new NotFoundException('Farmer market order not found');
      }

      // F3: nothing is sold on a CLOSED market day.
      if (farmerMarketOrder.marketDay?.status === 'CLOSED') {
        throw new ConflictException(
          'Sales cannot be recorded for a CLOSED market day',
        );
      }
      marketDayId = farmerMarketOrder.marketDayId;
    }

    if (dto.source === SaleSource.FARMER_MARKET && !dto.batchId) {
      throw new BadRequestException(
        'Batch ID is required for farmer market sales',
      );
    }

    if (dto.batchId) {
      const batch = await this.salesRepository.findBatchById(dto.batchId);

      if (!batch) {
        throw new NotFoundException('Batch not found');
      }

      if (batch.productId !== dto.productId) {
        throw new BadRequestException(
          'Batch does not belong to the selected product',
        );
      }
    }

    if (dto.stockMovementId) {
      const stockMovement = await this.salesRepository.findStockMovementById(
        dto.stockMovementId,
      );

      if (!stockMovement) {
        throw new NotFoundException('Stock movement not found');
      }

      if (stockMovement.productId !== dto.productId) {
        throw new BadRequestException(
          'Stock movement does not belong to the selected product',
        );
      }
    }

    if (
      dto.paymentStatus === SalePaymentStatus.PAID &&
      (dto.pendingAmount ?? 0) > 0
    ) {
      throw new BadRequestException('Pending amount must be 0 for a paid sale');
    }

    // P5: one source per sale — order dues live on the order's Payment.
    if (
      dto.orderId &&
      (dto.paymentStatus === SalePaymentStatus.PENDING ||
        (dto.pendingAmount ?? 0) > 0)
    ) {
      throw new BadRequestException(
        "Record order dues through the order's payment",
      );
    }

    if (
      dto.paymentStatus === SalePaymentStatus.PENDING &&
      (!dto.pendingAmount || dto.pendingAmount <= 0)
    ) {
      throw new BadRequestException(
        'Pending amount is required for a pending sale',
      );
    }

    // F4: a FARMER_MARKET sale can never exceed what is left of the stock sent.
    const marketGuard =
      dto.source === SaleSource.FARMER_MARKET && marketDayId && dto.batchId
        ? {
            marketDayId,
            productId: dto.productId,
            batchId: dto.batchId,
            quantity: dto.quantity,
          }
        : undefined;

    return this.salesRepository.create(
      {
        source: dto.source,
        quantity: dto.quantity,
        // TASK-21 WP-C: the price at the time of the sale (an order's own price when linked).
        unitPrice:
          (dto.orderId &&
            (await this.salesRepository.findOrderItemPrice(
              dto.orderId,
              dto.productId,
            ))) ||
          product.sellingPrice,
        paymentStatus: dto.paymentStatus,
        pendingAmount: dto.pendingAmount ?? 0,

        product: {
          connect: {
            id: dto.productId,
          },
        },

        ...(dto.orderId
          ? {
              order: {
                connect: {
                  id: dto.orderId,
                },
              },
            }
          : {}),

        ...(dto.farmerMarketOrderId
          ? {
              farmerMarketOrder: {
                connect: {
                  id: dto.farmerMarketOrderId,
                },
              },
            }
          : {}),

        ...(dto.batchId
          ? {
              batch: {
                connect: {
                  id: dto.batchId,
                },
              },
            }
          : {}),

        ...(dto.stockMovementId
          ? {
              stockMovement: {
                connect: {
                  id: dto.stockMovementId,
                },
              },
            }
          : {}),
      },
      marketGuard,
    );
  }

  async findAll() {
    return this.salesRepository.findAll();
  }

  async getPendingPayments(marketDayId?: string) {
    const sales = await this.salesRepository.findPendingPayments(marketDayId);

    const totalPendingAmount = sales.reduce(
      (total, sale) => total + Number(sale.pendingAmount),
      0,
    );

    return {
      totalPendingAmount: Number(totalPendingAmount.toFixed(2)),
      count: sales.length,
      records: sales,
    };
  }

  async clearPayment(id: string, dto: ClearSalePaymentDto, actorId?: string) {
    if (dto.mode === PaymentMode.PENDING) {
      throw new BadRequestException(
        'Choose how it was paid: Cash, UPI, Card or Bank transfer.',
      );
    }

    try {
      return await this.salesRepository.clearSalePayment(
        id,
        dto.amountReceived,
        dto.mode,
        dto.reference,
        actorId,
      );
    } catch (error) {
      if (error instanceof Error) {
        switch (error.message) {
          case 'SALE_NOT_FOUND':
            throw new NotFoundException('Sale not found');

          case 'AMOUNT_EXCEEDS_PENDING':
            throw new BadRequestException(
              'Amount exceeds pending or already cleared',
            );
        }
      }

      throw error;
    }
  }

  async findOne(id: string) {
    const sale = await this.salesRepository.findById(id);

    if (!sale) {
      throw new NotFoundException('Sale not found');
    }

    return sale;
  }

  async getPaymentHistory(saleId: string) {
    const sale = await this.salesRepository.findById(saleId);

    if (!sale) {
      throw new NotFoundException('Sale not found');
    }

    const transactions = await this.salesRepository.findPaymentHistory(saleId);

    return {
      saleId,
      paymentStatus: sale.paymentStatus,
      pendingAmount: sale.pendingAmount,
      transactionCount: transactions.length,
      transactions,
    };
  }

  async getPaymentReport(filters: PaymentReportQueryDto) {
    if (
      filters.fromDate &&
      filters.toDate &&
      new Date(filters.fromDate) > new Date(filters.toDate)
    ) {
      throw new BadRequestException('fromDate cannot be later than toDate');
    }

    const transactions = await this.salesRepository.getPaymentReport(filters);

    const totalReceived = transactions.reduce(
      (total, transaction) => total + Number(transaction.amount),
      0,
    );

    const paymentModeSummary = transactions.reduce<Record<string, number>>(
      (summary, transaction) => {
        summary[transaction.mode] =
          (summary[transaction.mode] ?? 0) + Number(transaction.amount);

        return summary;
      },
      {},
    );

    return {
      filters: {
        fromDate: filters.fromDate ?? null,
        toDate: filters.toDate ?? null,
        mode: filters.mode ?? null,
      },
      transactionCount: transactions.length,
      totalReceived: Number(totalReceived.toFixed(2)),
      paymentModeSummary: Object.fromEntries(
        Object.entries(paymentModeSummary).map(([mode, amount]) => [
          mode,
          Number(amount.toFixed(2)),
        ]),
      ),
      transactions,
    };
  }

  async exportPaymentReportCsv(filters: PaymentReportQueryDto) {
    const report = await this.getPaymentReport(filters);

    const headers = [
      'Payment Date',
      'Sale ID',
      'Sale Source',
      'Product',
      'Customer / Market Order',
      'Amount',
      'Payment Mode',
      'Reference',
    ];

    // Every cell below is already a string (TASK-12 P7: typed, behaviour unchanged).
    const escapeCsv = (value: string | null | undefined): string => {
      let text = value == null ? '' : String(value);

      // Prevent spreadsheet formula injection for text fields.
      if (/^[\t\r ]*[=+\-@]/.test(text)) {
        text = `'${text}`;
      }

      return `"${text.replace(/"/g, '""')}"`;
    };

    const rows = report.transactions.map((transaction) => {
      const sale = transaction.sale;

      const customerOrMarketOrder =
        sale.order?.customer?.customerName ??
        sale.farmerMarketOrder?.customerName ??
        '';

      return [
        transaction.paymentDate.toISOString(),
        sale.id,
        sale.source,
        sale.product.productName,
        customerOrMarketOrder,
        Number(transaction.amount).toFixed(2),
        transaction.mode,
        transaction.reference ?? '',
      ];
    });

    return [
      headers.map(escapeCsv).join(','),
      ...rows.map((row) => row.map(escapeCsv).join(',')),
    ].join('\r\n');
  }
}
