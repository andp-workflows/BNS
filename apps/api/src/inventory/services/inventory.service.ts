import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { StockMovementType } from '@prisma/client';

import { InventoryRepository } from '../repositories/inventory.repository';

@Injectable()
export class InventoryService {
  constructor(private readonly inventoryRepository: InventoryRepository) {}

  async createStockMovement(
    data: {
      batchId: string;
      productId: string;
      movementType: StockMovementType;
      quantity: number;
      note?: string;
      customerId?: string;
    },
    userId: string,
    role?: string,
  ) {
    const note = data.note?.trim();

    // BRD 10.3 movement rules. Production stock comes in through packing
    // (bulk packing runs or the lot's production entries), never through here.
    if (data.movementType === StockMovementType.ADJUSTMENT) {
      throw new BadRequestException(
        'ADJUSTMENT movements are not supported; use IN (Owner, with a note) or DAMAGE',
      );
    }
    if (data.movementType === StockMovementType.IN) {
      if (role !== 'ADMIN') {
        throw new ForbiddenException(
          'Only the Owner can record stock IN (opening stock or a correction)',
        );
      }
      if (!note) {
        throw new BadRequestException(
          'A note is required for stock IN (e.g. opening stock, correction)',
        );
      }
    }
    if (data.movementType === StockMovementType.RETURN && !note) {
      throw new BadRequestException('A note is required for a RETURN');
    }

    const batch = await this.inventoryRepository.findBatchById(data.batchId);

    if (!batch) {
      throw new NotFoundException('Batch not found');
    }

    if (batch.productId !== data.productId) {
      throw new BadRequestException(
        'Batch does not belong to the selected product',
      );
    }

    const product = await this.inventoryRepository.findProductById(
      data.productId,
    );

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const user = await this.inventoryRepository.findUserById(userId);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (!user.isActive) {
      throw new BadRequestException('User account is inactive');
    }

    if (data.quantity <= 0) {
      throw new BadRequestException('Quantity must be greater than 0');
    }

    if (data.customerId) {
      const customerTypes: StockMovementType[] = [
        StockMovementType.GIFT,
        StockMovementType.SAMPLE,
      ];
      if (!customerTypes.includes(data.movementType)) {
        throw new BadRequestException(
          'customerId is allowed only for GIFT or SAMPLE movements',
        );
      }

      const customer = await this.inventoryRepository.findCustomerById(
        data.customerId,
      );
      if (!customer) {
        throw new NotFoundException('Customer not found');
      }
    }

    return this.inventoryRepository.createStockMovement({
      batchId: data.batchId,
      productId: data.productId,
      userId,
      movementType: data.movementType,
      quantity: data.quantity,
      note: data.note,
      customerId: data.customerId,
    });
  }

  async findAllStockMovements() {
    return this.inventoryRepository.findAllStockMovements();
  }

  async findStockMovementsByBatchId(batchId: string) {
    const batch = await this.inventoryRepository.findBatchById(batchId);

    if (!batch) {
      throw new NotFoundException('Batch not found');
    }

    return this.inventoryRepository.findStockMovementsByBatchId(batchId);
  }

  async findStockMovementById(id: string) {
    const movement = await this.inventoryRepository.findStockMovementById(id);

    if (!movement) {
      throw new NotFoundException('Stock movement not found');
    }

    return movement;
  }
}
