import { orderTotal } from '../../payment/dues';
import { Injectable } from '@nestjs/common';
import { ReportsRepository } from '../repositories/reports.repository';
import { createCsv } from '../utils/csv.util';
import { createExcelFile } from '../utils/excel.util';
import { countsAgainstLot } from '../../farmer-market/market-stock';
import { salePrice } from '../owner-reports';
import {
  OrderFilters,
  dispatchStatusOf,
  invoiceStatusOf,
  paymentStatusOf,
} from '../../orders/order-status';

@Injectable()
export class ReportsExportService {
  constructor(private readonly reportsRepository: ReportsRepository) {}

  async exportProductsCsv(): Promise<string> {
    const products = await this.reportsRepository.getProductReport();

    return createCsv(
      [
        'Product ID',
        'Product Name',
        'Variant / Size',
        'Selling Price',
        'Active',
        'Website Available',
        'Created At',
        'Updated At',
      ],
      products.map((product) => ({
        'Product ID': product.id,
        'Product Name': product.productName,
        'Variant / Size': product.variantOrSize,
        'Selling Price': product.sellingPrice,
        Active: product.isActive,
        'Website Available': product.isWebsiteAvailable,
        'Created At': product.createdAt.toISOString(),
        'Updated At': product.updatedAt.toISOString(),
      })),
    );
  }

  async exportStockCsv(): Promise<string> {
    const batches = await this.reportsRepository.getBatchStockReport();

    return createCsv(
      [
        'Batch ID',
        'Batch Number',
        'Product ID',
        'Product Name',
        'Variant / Size',
        'Planned Quantity',
        'Current Quantity',
        'Expiry Date',
        'Batch Owner',
        'Bulk Batch',
        'Created At',
        'Updated At',
      ],
      batches.map((batch) => ({
        'Batch ID': batch.id,
        'Batch Number': batch.batchNumber,
        'Product ID': batch.product.id,
        'Product Name': batch.product.productName,
        'Variant / Size': batch.product.variantOrSize,
        'Planned Quantity': batch.plannedQuantity,
        'Current Quantity': batch.currentQuantity,
        'Expiry Date': batch.expiryDate.toISOString(),
        'Batch Owner': batch.batchOwner.fullName,
        'Bulk Batch': batch.bulkBatch?.code ?? '',
        'Created At': batch.createdAt.toISOString(),
        'Updated At': batch.updatedAt.toISOString(),
      })),
    );
  }

  async exportInventoryMovementsCsv(): Promise<string> {
    const movements = await this.reportsRepository.getInventoryMovementReport();

    return createCsv(
      [
        'Movement ID',
        'Movement Type',
        'Quantity',
        'Product ID',
        'Product Name',
        'Variant / Size',
        'Batch ID',
        'Batch Number',
        'Batch Expiry',
        'User ID',
        'User Name',
        'User Email',
        'Note',
        'Counts Against Lot',
        'Created At',
      ],
      movements.map((movement) => ({
        'Movement ID': movement.id,
        'Movement Type': movement.movementType,
        Quantity: movement.quantity,
        'Product ID': movement.product.id,
        'Product Name': movement.product.productName,
        'Variant / Size': movement.product.variantOrSize,
        'Batch ID': movement.batch.id,
        'Batch Number': movement.batch.batchNumber,
        'Batch Expiry': movement.batch.expiryDate.toISOString(),
        'User ID': movement.user.id,
        'User Name': movement.user.fullName,
        'User Email': movement.user.email,
        Note: movement.note,
        // Market-day gift/sample/damage left the lot with the transfer OUT.
        'Counts Against Lot': countsAgainstLot(movement) ? 'Yes' : 'No',
        'Created At': movement.createdAt.toISOString(),
      })),
    );
  }

  async exportOrdersCsv(filters: OrderFilters = {}): Promise<string> {
    const orders = await this.reportsRepository.getOrderReport(filters);

    return createCsv(
      [
        'Order ID',
        'Order Type',
        'Order Status',
        'Source',
        'Payment Status',
        'Invoice Status',
        'Dispatch Status',
        'Customer ID',
        'Customer Name',
        'Customer Phone',
        'Customer Email',
        'Product',
        'Variant / Size',
        'Quantity',
        'Unit Price',
        'Notes',
        'Created At',
        'Shipping Charge',
        'Order Total',
      ],
      orders.flatMap((order) =>
        order.items.map((item, i) => ({
          'Order ID': order.id,
          'Order Type': order.orderType,
          'Order Status': order.status,
          Source: order.orderType,
          'Payment Status': paymentStatusOf(order),
          'Invoice Status': invoiceStatusOf(order),
          'Dispatch Status': dispatchStatusOf(order),
          'Customer ID': order.customer.id,
          'Customer Name': order.customer.customerName,
          'Customer Phone': order.customer.phone,
          'Customer Email': order.customer.email,
          Product: item.product.productName,
          'Variant / Size': item.product.variantOrSize,
          Quantity: item.quantity,
          'Unit Price': item.unitPrice,
          Notes: order.notes,
          'Created At': order.createdAt.toISOString(),
          // Once per order, on its first line, so the column adds up.
          'Shipping Charge': i ? '' : order.shippingCharge,
          'Order Total': i ? '' : orderTotal(order),
        })),
      ),
    );
  }

  async exportPaymentsCsv(): Promise<string> {
    const payments = await this.reportsRepository.getPaymentReport();

    return createCsv(
      [
        'Payment ID',
        'Order ID',
        'Customer ID',
        'Customer Name',
        'Payment Mode',
        'Amount',
        'Payment Date',
        'Created At',
        'Expected Amount',
        'Expected Mode',
        'Reference',
      ],
      payments.map((payment) => ({
        'Payment ID': payment.id,
        'Order ID': payment.order.id,
        'Customer ID': payment.order.customer.id,
        'Customer Name': payment.order.customer.customerName,
        'Payment Mode': payment.mode,
        Amount: payment.amount,
        'Payment Date': payment.paymentDate.toISOString(),
        'Created At': payment.createdAt.toISOString(),
        'Expected Amount': payment.pendingAmount ?? '',
        'Expected Mode': payment.pendingMode ?? '',
        Reference: payment.reference ?? '',
      })),
    );
  }

  async exportSalesCsv(): Promise<string> {
    const sales = await this.reportsRepository.getSalesReport();

    return createCsv(
      [
        'Sale ID',
        'Source',
        'Product ID',
        'Product Name',
        'Variant / Size',
        'Batch ID',
        'Batch Number',
        'Quantity',
        'Payment Status',
        'Pending Amount',
        'Order ID',
        'Farmer Market Order ID',
        'Stock Movement ID',
        'Created At',
        'Unit Price',
        'Line Value',
      ],
      sales.map((sale) => ({
        'Sale ID': sale.id,
        Source: sale.source,
        'Product ID': sale.product.id,
        'Product Name': sale.product.productName,
        'Variant / Size': sale.product.variantOrSize,
        'Batch ID': sale.batch?.id,
        'Batch Number': sale.batch?.batchNumber,
        Quantity: sale.quantity,
        'Payment Status': sale.paymentStatus,
        'Pending Amount': sale.pendingAmount,
        'Order ID': sale.order?.id,
        'Farmer Market Order ID': sale.farmerMarketOrder?.id,
        'Stock Movement ID': sale.stockMovement?.id,
        'Created At': sale.createdAt.toISOString(),
        'Unit Price': salePrice(sale),
        'Line Value':
          Math.round(Number(sale.quantity) * salePrice(sale) * 100) / 100,
      })),
    );
  }

  async exportProductsExcel(): Promise<Buffer> {
    const products = await this.reportsRepository.getProductReport();

    return createExcelFile(
      'Products',
      [
        'Product ID',
        'Product Name',
        'Variant / Size',
        'Selling Price',
        'Active',
        'Website Available',
        'Created At',
        'Updated At',
      ],
      products.map((product) => [
        product.id,
        product.productName,
        product.variantOrSize,
        Number(product.sellingPrice),
        product.isActive,
        product.isWebsiteAvailable,
        product.createdAt.toISOString(),
        product.updatedAt.toISOString(),
      ]),
    );
  }

  async exportStockExcel(): Promise<Buffer> {
    const batches = await this.reportsRepository.getBatchStockReport();

    return createExcelFile(
      'Stock',
      [
        'Batch ID',
        'Batch Number',
        'Product ID',
        'Product Name',
        'Variant / Size',
        'Planned Quantity',
        'Current Quantity',
        'Expiry Date',
        'Batch Owner',
        'Bulk Batch',
        'Created At',
        'Updated At',
      ],
      batches.map((batch) => [
        batch.id,
        batch.batchNumber,
        batch.product.id,
        batch.product.productName,
        batch.product.variantOrSize,
        Number(batch.plannedQuantity),
        Number(batch.currentQuantity),
        batch.expiryDate.toISOString(),
        batch.batchOwner.fullName,
        batch.bulkBatch?.code ?? '',
        batch.createdAt.toISOString(),
        batch.updatedAt.toISOString(),
      ]),
    );
  }

  async exportInventoryMovementsExcel(): Promise<Buffer> {
    const movements = await this.reportsRepository.getInventoryMovementReport();

    return createExcelFile(
      'Inventory Movements',
      [
        'Movement ID',
        'Movement Type',
        'Quantity',
        'Product ID',
        'Product Name',
        'Variant / Size',
        'Batch ID',
        'Batch Number',
        'Batch Expiry',
        'User ID',
        'User Name',
        'User Email',
        'Note',
        'Counts Against Lot',
        'Created At',
      ],
      movements.map((movement) => [
        movement.id,
        movement.movementType,
        Number(movement.quantity),
        movement.product.id,
        movement.product.productName,
        movement.product.variantOrSize,
        movement.batch.id,
        movement.batch.batchNumber,
        movement.batch.expiryDate.toISOString(),
        movement.user.id,
        movement.user.fullName,
        movement.user.email,
        movement.note,
        countsAgainstLot(movement) ? 'Yes' : 'No',
        movement.createdAt.toISOString(),
      ]),
    );
  }

  async exportOrdersExcel(filters: OrderFilters = {}): Promise<Buffer> {
    const orders = await this.reportsRepository.getOrderReport(filters);

    return createExcelFile(
      'Orders',
      [
        'Order ID',
        'Order Type',
        'Order Status',
        'Source',
        'Payment Status',
        'Invoice Status',
        'Dispatch Status',
        'Customer ID',
        'Customer Name',
        'Customer Phone',
        'Customer Email',
        'Product',
        'Variant / Size',
        'Quantity',
        'Unit Price',
        'Notes',
        'Created At',
        'Shipping Charge',
        'Order Total',
      ],
      orders.flatMap((order) =>
        order.items.map((item, i) => [
          order.id,
          order.orderType,
          order.status,
          order.orderType,
          paymentStatusOf(order),
          invoiceStatusOf(order),
          dispatchStatusOf(order),
          order.customer.id,
          order.customer.customerName,
          order.customer.phone,
          order.customer.email,
          item.product.productName,
          item.product.variantOrSize,
          Number(item.quantity),
          Number(item.unitPrice),
          order.notes,
          order.createdAt.toISOString(),
          i ? '' : Number(order.shippingCharge),
          i ? '' : orderTotal(order),
        ]),
      ),
    );
  }

  async exportPaymentsExcel(): Promise<Buffer> {
    const payments = await this.reportsRepository.getPaymentReport();

    return createExcelFile(
      'Payments',
      [
        'Payment ID',
        'Order ID',
        'Customer ID',
        'Customer Name',
        'Payment Mode',
        'Amount',
        'Payment Date',
        'Created At',
      ],
      payments.map((payment) => [
        payment.id,
        payment.order.id,
        payment.order.customer.id,
        payment.order.customer.customerName,
        payment.mode,
        Number(payment.amount),
        payment.paymentDate.toISOString(),
        payment.createdAt.toISOString(),
      ]),
    );
  }

  async exportSalesExcel(): Promise<Buffer> {
    const sales = await this.reportsRepository.getSalesReport();

    return createExcelFile(
      'Sales',
      [
        'Sale ID',
        'Source',
        'Product ID',
        'Product Name',
        'Variant / Size',
        'Batch ID',
        'Batch Number',
        'Quantity',
        'Payment Status',
        'Pending Amount',
        'Order ID',
        'Farmer Market Order ID',
        'Stock Movement ID',
        'Created At',
        'Unit Price',
        'Line Value',
      ],
      sales.map((sale) => [
        sale.id,
        sale.source,
        sale.product.id,
        sale.product.productName,
        sale.product.variantOrSize,
        sale.batch?.id,
        sale.batch?.batchNumber,
        Number(sale.quantity),
        sale.paymentStatus,
        Number(sale.pendingAmount),
        sale.order?.id,
        sale.farmerMarketOrder?.id,
        sale.stockMovement?.id,
        sale.createdAt.toISOString(),
        salePrice(sale),
        Math.round(Number(sale.quantity) * salePrice(sale) * 100) / 100,
      ]),
    );
  }
}
