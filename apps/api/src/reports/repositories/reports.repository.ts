import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { loadDues } from '../../payment/dues';
import { ActivityFilters, activitySummary } from '../activity-summary';
import { DispatchStatus, StockMovementType } from '@prisma/client';
import { dateRange } from '../../common/date-range';
import { marketDayLines } from '../../farmer-market/market-stock';
import {
  ORDER_INCLUDE,
  OrderFilters,
  orderWhere,
} from '../../orders/order-status';

@Injectable()
export class ReportsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getProductReport() {
    return this.prisma.product.findMany({
      orderBy: { productName: 'asc' },
      select: {
        id: true,
        productName: true,
        variantOrSize: true,
        sellingPrice: true,
        isActive: true,
        isWebsiteAvailable: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async getBatchStockReport() {
    return this.prisma.batch.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        product: {
          select: {
            id: true,
            productName: true,
            variantOrSize: true,
          },
        },
        batchOwner: { select: { fullName: true } },
        bulkBatch: { select: { code: true } },
      },
    });
  }

  async getInventoryMovementReport() {
    return this.prisma.stockMovement.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        product: {
          select: {
            id: true,
            productName: true,
            variantOrSize: true,
          },
        },
        batch: {
          select: {
            id: true,
            batchNumber: true,
            expiryDate: true,
          },
        },
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });
  }

  /** O4: same filters as GET /orders. */
  async getOrderReport(filters: OrderFilters = {}) {
    return this.prisma.order.findMany({
      where: orderWhere(filters),
      orderBy: { createdAt: 'desc' },
      include: ORDER_INCLUDE,
    });
  }

  async getPaymentReport() {
    return this.prisma.payment.findMany({
      orderBy: { paymentDate: 'desc' },
      include: {
        order: {
          include: {
            customer: true,
          },
        },
      },
    });
  }

  /** TASK-08 P2: the one dues rule (orders + market sales), one row per open due. */
  async getPendingPaymentReport() {
    return (await loadDues(this.prisma)).rows;
  }

  /** I4: invoices in an invoice-date range, with what the dues rule needs. */
  async getInvoicesForExport(from?: string, to?: string) {
    const invoiceDate = dateRange(from, to);
    return this.prisma.invoice.findMany({
      where: invoiceDate ? { invoiceDate } : {},
      orderBy: { invoiceDate: 'desc' },
      include: {
        order: { include: { customer: true, items: true, payment: true } },
      },
    });
  }

  /** D1: dispatches by status and date (dispatch date, or created date if not yet dispatched). */
  async getDispatchesForExport(
    status?: DispatchStatus,
    from?: string,
    to?: string,
  ) {
    const range = dateRange(from, to);
    return this.prisma.dispatch.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(range
          ? {
              OR: [
                { dispatchDate: range },
                { dispatchDate: null, createdAt: range },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: { order: { include: { customer: true } } },
    });
  }

  async getInvoiceReport() {
    return this.prisma.invoice.findMany({
      orderBy: { invoiceDate: 'desc' },
      include: {
        order: {
          include: {
            customer: true,
          },
        },
      },
    });
  }

  async getSalesReport() {
    return this.prisma.sale.findMany({
      // TASK-13 WP-A: sales of cancelled orders (stock returned) are not sales.
      where: {
        OR: [{ orderId: null }, { order: { status: { not: 'CANCELLED' } } }],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        product: {
          select: {
            id: true,
            productName: true,
            variantOrSize: true,
            sellingPrice: true,
          },
        },
        batch: {
          select: {
            id: true,
            batchNumber: true,
            expiryDate: true,
          },
        },
        order: {
          include: {
            customer: true,
          },
        },
        farmerMarketOrder: {
          include: {
            marketDay: true,
          },
        },
        stockMovement: {
          select: {
            id: true,
            movementType: true,
            quantity: true,
            createdAt: true,
          },
        },
      },
    });
  }

  async getFarmerMarketReport() {
    return this.prisma.farmerMarketOrder.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        marketDay: true,
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        items: {
          include: {
            product: {
              select: {
                id: true,
                productName: true,
                variantOrSize: true,
                sellingPrice: true,
              },
            },
          },
        },
        sales: {
          include: {
            product: {
              select: {
                id: true,
                productName: true,
                variantOrSize: true,
              },
            },
            batch: {
              select: {
                id: true,
                batchNumber: true,
              },
            },
          },
        },
      },
    });
  }

  async getSpecialStockMovementReport() {
    return this.prisma.stockMovement.findMany({
      where: {
        movementType: {
          in: [
            StockMovementType.GIFT,
            StockMovementType.SAMPLE,
            StockMovementType.DAMAGE,
            StockMovementType.RETURN,
          ],
        },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        product: {
          select: {
            id: true,
            productName: true,
            variantOrSize: true,
          },
        },
        batch: {
          select: {
            id: true,
            batchNumber: true,
          },
        },
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });
  }

  async getEmployeeActivityReport() {
    return this.prisma.stockMovement.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            role: true,
            isActive: true,
          },
        },
        product: {
          select: {
            id: true,
            productName: true,
            variantOrSize: true,
          },
        },
        batch: {
          select: {
            id: true,
            batchNumber: true,
          },
        },
      },
    });
  }

  async getWebsiteOrdersReport() {
    return this.prisma.order.findMany({
      where: {
        orderType: 'WEBSITE',
      },
      orderBy: { createdAt: 'desc' },
      include: {
        customer: true,
        items: {
          include: {
            product: {
              select: {
                id: true,
                productName: true,
                variantOrSize: true,
                sellingPrice: true,
              },
            },
          },
        },
        payment: true,
        invoice: true,
        dispatch: true,
        packaging: true,
      },
    });
  }

  /** R3: one activity summary, one source per activity type. */
  async getActivitySummary(filters: ActivityFilters) {
    return activitySummary(this.prisma, filters);
  }

  async getIncentiveActivityReport() {
    return this.prisma.stockMovement.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            role: true,
            isActive: true,
          },
        },
        product: {
          select: {
            id: true,
            productName: true,
            variantOrSize: true,
          },
        },
        batch: {
          select: {
            id: true,
            batchNumber: true,
          },
        },
      },
    });
  }

  async getMarketDayPrintData(marketDayId: string) {
    return this.prisma.marketDay.findUnique({
      where: {
        id: marketDayId,
      },
      include: {
        orders: {
          orderBy: {
            createdAt: 'asc',
          },
          include: {
            items: {
              include: {
                product: {
                  select: {
                    id: true,
                    productName: true,
                    variantOrSize: true,
                    sellingPrice: true,
                  },
                },
              },
            },
          },
        },
        marketStocks: {
          orderBy: {
            createdAt: 'asc',
          },
          include: {
            product: {
              select: {
                id: true,
                productName: true,
                variantOrSize: true,
                sellingPrice: true,
              },
            },
            batch: {
              select: {
                id: true,
                batchNumber: true,
                expiryDate: true,
              },
            },
          },
        },
      },
    });
  }

  /** Per product batch at a market day (same helper as the F4 stock-sent guard). */
  async getMarketDayLines(marketDayId: string) {
    return marketDayLines(this.prisma, marketDayId);
  }

  async getDayCloseReport(marketDayId: string) {
    return this.prisma.marketDay.findUnique({
      where: {
        id: marketDayId,
      },
      include: {
        marketStocks: {
          orderBy: {
            createdAt: 'asc',
          },
          include: {
            product: {
              select: {
                id: true,
                productName: true,
                variantOrSize: true,
              },
            },
            batch: {
              select: {
                id: true,
                batchNumber: true,
                expiryDate: true,
              },
            },
          },
        },

        orders: {
          orderBy: {
            createdAt: 'asc',
          },
          include: {
            items: {
              include: {
                product: {
                  select: {
                    id: true,
                    productName: true,
                    variantOrSize: true,
                  },
                },
              },
            },
            sales: {
              include: {
                product: {
                  select: {
                    id: true,
                    productName: true,
                    variantOrSize: true,
                  },
                },
                batch: {
                  select: {
                    id: true,
                    batchNumber: true,
                  },
                },
                stockMovement: true,
              },
            },
          },
        },

        stockMovements: {
          where: {
            movementType: {
              in: ['GIFT', 'SAMPLE', 'DAMAGE', 'RETURN'],
            },
          },
          orderBy: {
            createdAt: 'asc',
          },
          include: {
            product: {
              select: {
                id: true,
                productName: true,
                variantOrSize: true,
              },
            },
            batch: {
              select: {
                id: true,
                batchNumber: true,
              },
            },
            user: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
        },
      },
    });
  }
}
