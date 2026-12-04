import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DispatchStatus, OrderStatus, PackagingStatus } from '@prisma/client';

import { CreateDispatchDto } from '../dto/create-dispatch.dto';
import { UpdateDispatchStatusDto } from '../dto/update-dispatch-status.dto';
import { DispatchRepository } from '../repositories/dispatch.repository';
import { canDispatch } from '../../orders/order-status';

@Injectable()
export class DispatchService {
  constructor(private readonly dispatchRepository: DispatchRepository) {}

  async createDispatch(dto: CreateDispatchDto) {
    const existingDispatch =
      await this.dispatchRepository.findDispatchByOrderId(dto.orderId);

    if (existingDispatch) {
      throw new ConflictException('Dispatch already exists for this order');
    }

    const order = await this.dispatchRepository.findOrderForDispatch(
      dto.orderId,
    );

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.status !== OrderStatus.CONFIRMED) {
      throw new BadRequestException('Only confirmed orders can be dispatched');
    }

    if (order.packaging?.status !== PackagingStatus.PACKED) {
      throw new BadRequestException(
        'Order must be packed before dispatch can be created',
      );
    }

    return this.dispatchRepository.createDispatch({
      orderId: dto.orderId,
      notes: dto.notes,
    });
  }

  async getAllDispatches() {
    return this.dispatchRepository.findAllDispatches();
  }

  async getDispatchById(id: string) {
    const dispatch = await this.dispatchRepository.findDispatchById(id);

    if (!dispatch) {
      throw new NotFoundException('Dispatch not found');
    }

    return dispatch;
  }

  async updateDispatchStatus(
    id: string,
    dto: UpdateDispatchStatusDto,
    actorId?: string,
  ) {
    const dispatch = await this.dispatchRepository.findDispatchById(id);

    if (!dispatch) {
      throw new NotFoundException('Dispatch not found');
    }

    if (dispatch.status === dto.status) {
      // D1: same status — only the notes may change.
      return dto.notes !== undefined
        ? this.dispatchRepository.updateDispatchStatus(
            id,
            dto.status,
            dto.notes,
          )
        : dispatch;
    }

    const allowedTransitions: Record<DispatchStatus, DispatchStatus[]> = {
      PENDING: [DispatchStatus.READY],
      READY: [DispatchStatus.DISPATCHED],
      DISPATCHED: [DispatchStatus.DELIVERED],
      DELIVERED: [],
    };

    if (!allowedTransitions[dispatch.status].includes(dto.status)) {
      throw new BadRequestException(
        `Invalid dispatch status transition: ${dispatch.status} -> ${dto.status}`,
      );
    }

    if (
      dto.status === DispatchStatus.DISPATCHED &&
      dispatch.order.packaging?.status !== PackagingStatus.PACKED
    ) {
      throw new BadRequestException('Order must be packed before dispatch');
    }

    // O6: same rule as PATCH /orders/:id/status (BRD 10.7 default).
    if (dto.status === DispatchStatus.DISPATCHED) {
      const dispatchable = canDispatch(dispatch.order);
      if (!dispatchable.ok) throw new ConflictException(dispatchable.reason);
    }

    const orderAudit = (
      status: OrderStatus,
    ): [] | [{ actorId: string; from: OrderStatus }] =>
      actorId && dispatch.order.status !== status
        ? [{ actorId, from: dispatch.order.status }]
        : [];

    const updatedDispatch = await this.dispatchRepository.updateDispatchStatus(
      id,
      dto.status,
      ...(dto.notes !== undefined ? [dto.notes] : []),
    );

    if (dto.status === DispatchStatus.DISPATCHED) {
      await this.dispatchRepository.updateRelatedOrderStatus(
        dispatch.orderId,
        OrderStatus.DISPATCHED,
        ...orderAudit(OrderStatus.DISPATCHED),
      );
    }

    if (dto.status === DispatchStatus.DELIVERED) {
      await this.dispatchRepository.updateRelatedOrderStatus(
        dispatch.orderId,
        OrderStatus.DELIVERED,
        ...orderAudit(OrderStatus.DELIVERED),
      );
    }

    return updatedDispatch;
  }
}
