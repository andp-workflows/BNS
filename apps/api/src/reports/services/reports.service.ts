import { Injectable, NotFoundException } from '@nestjs/common';
import { ReportsRepository } from '../repositories/reports.repository';
import { countsAgainstLot } from '../../farmer-market/market-stock';
import { ActivityFilters } from '../activity-summary';

@Injectable()
export class ReportsService {
  constructor(private readonly reportsRepository: ReportsRepository) {}

  async getProductReport() {
    return this.reportsRepository.getProductReport();
  }

  async getBatchStockReport() {
    return this.reportsRepository.getBatchStockReport();
  }

  async getInventoryMovementReport() {
    const rows = await this.reportsRepository.getInventoryMovementReport();
    // Market-day gift/sample/damage left the lot with the transfer OUT: not counted again.
    return rows.map((m) => ({ ...m, countsAgainstLot: countsAgainstLot(m) }));
  }

  async getOrderReport() {
    return this.reportsRepository.getOrderReport();
  }

  async getPaymentReport() {
    return this.reportsRepository.getPaymentReport();
  }

  async getPendingPaymentReport() {
    return this.reportsRepository.getPendingPaymentReport();
  }

  async getInvoiceReport() {
    return this.reportsRepository.getInvoiceReport();
  }

  async getSalesReport() {
    return this.reportsRepository.getSalesReport();
  }

  async getFarmerMarketReport() {
    return this.reportsRepository.getFarmerMarketReport();
  }

  async getSpecialStockMovementReport() {
    const rows = await this.reportsRepository.getSpecialStockMovementReport();
    // Market-day gift/sample/damage left the lot with the transfer OUT: not counted again.
    return rows.map((m) => ({ ...m, countsAgainstLot: countsAgainstLot(m) }));
  }

  async getEmployeeActivityReport() {
    return this.reportsRepository.getEmployeeActivityReport();
  }

  async getWebsiteOrdersReport() {
    return this.reportsRepository.getWebsiteOrdersReport();
  }

  /** R3: the one activity summary (see activity-summary.ts). */
  async getActivitySummary(filters: ActivityFilters) {
    return this.reportsRepository.getActivitySummary(filters);
  }

  async getIncentiveActivityReport() {
    const activities =
      await this.reportsRepository.getIncentiveActivityReport();

    const summary = new Map<
      string,
      {
        userId: string;
        employeeName: string;
        email: string;
        role: string;
        isActive: boolean;
        totalActivities: number;
        totalQuantity: number;
      }
    >();

    for (const activity of activities) {
      const existing = summary.get(activity.userId);

      if (existing) {
        existing.totalActivities += 1;
        existing.totalQuantity += Number(activity.quantity);
        continue;
      }

      summary.set(activity.userId, {
        userId: activity.userId,
        employeeName: activity.user.fullName,
        email: activity.user.email,
        role: activity.user.role,
        isActive: activity.user.isActive,
        totalActivities: 1,
        totalQuantity: Number(activity.quantity),
      });
    }

    return Array.from(summary.values());
  }

  async getMarketDayPrintData(marketDayId: string) {
    return this.reportsRepository.getMarketDayPrintData(marketDayId);
  }

  async getDayCloseReport(marketDayId: string) {
    const marketDay =
      await this.reportsRepository.getDayCloseReport(marketDayId);

    if (!marketDay) {
      throw new NotFoundException('Market day not found');
    }

    const summary = new Map<
      string,
      {
        productId: string;
        productName: string;
        variantOrSize: string | null;
        quantitySent: number;
        quantitySold: number;
        quantityGift: number;
        quantitySample: number;
        quantityDamaged: number;
        quantityReturned: number;
      }
    >();

    // 1. Initialize products with market stock sent
    for (const stock of marketDay.marketStocks) {
      const existing = summary.get(stock.productId);

      if (existing) {
        existing.quantitySent += Number(stock.quantitySent);
      } else {
        summary.set(stock.productId, {
          productId: stock.productId,
          productName: stock.product.productName,
          variantOrSize: stock.product.variantOrSize,
          quantitySent: Number(stock.quantitySent),
          quantitySold: 0,
          quantityGift: 0,
          quantitySample: 0,
          quantityDamaged: 0,
          quantityReturned: 0,
        });
      }
    }

    // 2. Add sold quantities from sales
    for (const order of marketDay.orders) {
      for (const sale of order.sales) {
        let existing = summary.get(sale.productId);

        if (!existing) {
          existing = {
            productId: sale.productId,
            productName: sale.product.productName,
            variantOrSize: sale.product.variantOrSize,
            quantitySent: 0,
            quantitySold: 0,
            quantityGift: 0,
            quantitySample: 0,
            quantityDamaged: 0,
            quantityReturned: 0,
          };

          summary.set(sale.productId, existing);
        }

        existing.quantitySold += Number(sale.quantity);
      }
    }

    // 3. Add GIFT, SAMPLE, DAMAGE and RETURN movements
    const stockMovements = marketDay.stockMovements ?? [];

    for (const movement of stockMovements) {
      let existing = summary.get(movement.productId);

      if (!existing) {
        existing = {
          productId: movement.productId,
          productName: movement.product.productName,
          variantOrSize: movement.product.variantOrSize,
          quantitySent: 0,
          quantitySold: 0,
          quantityGift: 0,
          quantitySample: 0,
          quantityDamaged: 0,
          quantityReturned: 0,
        };

        summary.set(movement.productId, existing);
      }

      const quantity = Number(movement.quantity);

      switch (movement.movementType) {
        case 'GIFT':
          existing.quantityGift += quantity;
          break;

        case 'SAMPLE':
          existing.quantitySample += quantity;
          break;

        case 'DAMAGE':
          existing.quantityDamaged += quantity;
          break;

        case 'RETURN':
          existing.quantityReturned += quantity;
          break;
      }
    }

    // 4. Calculate product-wise remaining stock
    const productSummary = Array.from(summary.values()).map((item) => {
      const remainingStock = Number(
        (
          item.quantitySent -
          item.quantitySold -
          item.quantityGift -
          item.quantitySample -
          item.quantityDamaged -
          item.quantityReturned
        ).toFixed(2),
      );

      return {
        ...item,
        remainingStock,
        hasMismatch: remainingStock < 0,
      };
    });

    // 5. Calculate overall totals
    const totals = productSummary.reduce(
      (total, item) => ({
        totalSent: total.totalSent + item.quantitySent,
        totalSold: total.totalSold + item.quantitySold,
        totalGift: total.totalGift + item.quantityGift,
        totalSample: total.totalSample + item.quantitySample,
        totalDamaged: total.totalDamaged + item.quantityDamaged,
        totalReturned: total.totalReturned + item.quantityReturned,
        remainingStock: total.remainingStock + item.remainingStock,
      }),
      {
        totalSent: 0,
        totalSold: 0,
        totalGift: 0,
        totalSample: 0,
        totalDamaged: 0,
        totalReturned: 0,
        remainingStock: 0,
      },
    );

    const hasMismatch = productSummary.some((item) => item.hasMismatch);

    // F7: per product + batch; ANY remaining ≠ 0 is unaccounted stock.
    const lines = await this.reportsRepository.getMarketDayLines(marketDayId);
    const unaccountedLines = lines.filter((l) => l.unaccounted).length;

    return {
      marketDayId: marketDay.id,
      marketDate: marketDay.marketDate,
      status: marketDay.status,

      summary: {
        totalSent: Number(totals.totalSent.toFixed(2)),
        totalSold: Number(totals.totalSold.toFixed(2)),
        totalGift: Number(totals.totalGift.toFixed(2)),
        totalSample: Number(totals.totalSample.toFixed(2)),
        totalDamaged: Number(totals.totalDamaged.toFixed(2)),
        totalReturned: Number(totals.totalReturned.toFixed(2)),
        remainingStock: Number(totals.remainingStock.toFixed(2)),
        hasMismatch,
      },

      venue: marketDay.venue,
      lines,
      unaccountedLines,
      products: productSummary,
      orders: marketDay.orders,
      stockMovements,
      hasMismatch,
    };
  }
}
