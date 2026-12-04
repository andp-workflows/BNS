import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DispatchStatus, OrderStatus, PackagingStatus } from '@prisma/client';

import { DispatchService } from './dispatch.service';
import { DispatchRepository } from '../repositories/dispatch.repository';

describe('DispatchService', () => {
  let service: DispatchService;

  const dispatchRepository = {
    findDispatchByOrderId: jest.fn(),
    findOrderForDispatch: jest.fn(),
    createDispatch: jest.fn(),
    findAllDispatches: jest.fn(),
    findDispatchById: jest.fn(),
    updateDispatchStatus: jest.fn(),
    updateRelatedOrderStatus: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new DispatchService(
      dispatchRepository as unknown as DispatchRepository,
    );
  });

  const confirmedPackedOrder = {
    id: 'order-1',
    status: OrderStatus.CONFIRMED,
    packaging: {
      status: PackagingStatus.PACKED,
    },
  };

  const mockDispatch = {
    id: 'dispatch-1',
    orderId: 'order-1',
    status: DispatchStatus.PENDING,
    order: confirmedPackedOrder,
  };

  const createDto = {
    orderId: 'order-1',
    notes: 'Ready for courier pickup',
  };

  describe('createDispatch', () => {
    it('creates dispatch for a confirmed and packed order', async () => {
      dispatchRepository.findDispatchByOrderId.mockResolvedValue(null);
      dispatchRepository.findOrderForDispatch.mockResolvedValue(
        confirmedPackedOrder,
      );
      dispatchRepository.createDispatch.mockResolvedValue(mockDispatch);

      await expect(service.createDispatch(createDto)).resolves.toEqual(
        mockDispatch,
      );

      expect(dispatchRepository.createDispatch).toHaveBeenCalledWith({
        orderId: 'order-1',
        notes: 'Ready for courier pickup',
      });
    });

    it('rejects duplicate dispatch for the same order', async () => {
      dispatchRepository.findDispatchByOrderId.mockResolvedValue(mockDispatch);

      await expect(service.createDispatch(createDto)).rejects.toBeInstanceOf(
        ConflictException,
      );

      expect(dispatchRepository.createDispatch).not.toHaveBeenCalled();
    });

    it('rejects when order does not exist', async () => {
      dispatchRepository.findDispatchByOrderId.mockResolvedValue(null);
      dispatchRepository.findOrderForDispatch.mockResolvedValue(null);

      await expect(service.createDispatch(createDto)).rejects.toBeInstanceOf(
        NotFoundException,
      );

      expect(dispatchRepository.createDispatch).not.toHaveBeenCalled();
    });

    it('rejects when order is not confirmed', async () => {
      dispatchRepository.findDispatchByOrderId.mockResolvedValue(null);
      dispatchRepository.findOrderForDispatch.mockResolvedValue({
        ...confirmedPackedOrder,
        status: OrderStatus.PENDING,
      });

      await expect(service.createDispatch(createDto)).rejects.toBeInstanceOf(
        BadRequestException,
      );

      expect(dispatchRepository.createDispatch).not.toHaveBeenCalled();
    });

    it('rejects when order is not packed', async () => {
      dispatchRepository.findDispatchByOrderId.mockResolvedValue(null);
      dispatchRepository.findOrderForDispatch.mockResolvedValue({
        ...confirmedPackedOrder,
        packaging: {
          status: PackagingStatus.PENDING,
        },
      });

      await expect(service.createDispatch(createDto)).rejects.toBeInstanceOf(
        BadRequestException,
      );

      expect(dispatchRepository.createDispatch).not.toHaveBeenCalled();
    });

    it('rejects when order has no packaging record', async () => {
      dispatchRepository.findDispatchByOrderId.mockResolvedValue(null);
      dispatchRepository.findOrderForDispatch.mockResolvedValue({
        ...confirmedPackedOrder,
        packaging: null,
      });

      await expect(service.createDispatch(createDto)).rejects.toBeInstanceOf(
        BadRequestException,
      );

      expect(dispatchRepository.createDispatch).not.toHaveBeenCalled();
    });
  });

  describe('getAllDispatches', () => {
    it('returns all dispatch records', async () => {
      const records = [mockDispatch];
      dispatchRepository.findAllDispatches.mockResolvedValue(records);

      await expect(service.getAllDispatches()).resolves.toEqual(records);
    });
  });

  describe('getDispatchById', () => {
    it('returns dispatch when it exists', async () => {
      dispatchRepository.findDispatchById.mockResolvedValue(mockDispatch);

      await expect(service.getDispatchById('dispatch-1')).resolves.toEqual(
        mockDispatch,
      );
    });

    it('throws when dispatch does not exist', async () => {
      dispatchRepository.findDispatchById.mockResolvedValue(null);

      await expect(
        service.getDispatchById('missing-id'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('updateDispatchStatus', () => {
    it('returns existing dispatch when status is unchanged', async () => {
      dispatchRepository.findDispatchById.mockResolvedValue(mockDispatch);

      await expect(
        service.updateDispatchStatus('dispatch-1', {
          status: DispatchStatus.PENDING,
        }),
      ).resolves.toEqual(mockDispatch);

      expect(dispatchRepository.updateDispatchStatus).not.toHaveBeenCalled();
    });

    it('throws when dispatch does not exist', async () => {
      dispatchRepository.findDispatchById.mockResolvedValue(null);

      await expect(
        service.updateDispatchStatus('missing-id', {
          status: DispatchStatus.READY,
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('allows transition from PENDING to READY', async () => {
      const readyDispatch = {
        ...mockDispatch,
        status: DispatchStatus.READY,
      };

      dispatchRepository.findDispatchById.mockResolvedValue(mockDispatch);
      dispatchRepository.updateDispatchStatus.mockResolvedValue(readyDispatch);

      await expect(
        service.updateDispatchStatus('dispatch-1', {
          status: DispatchStatus.READY,
        }),
      ).resolves.toEqual(readyDispatch);

      expect(dispatchRepository.updateDispatchStatus).toHaveBeenCalledWith(
        'dispatch-1',
        DispatchStatus.READY,
      );

      expect(
        dispatchRepository.updateRelatedOrderStatus,
      ).not.toHaveBeenCalled();
    });

    it('allows transition from READY to DISPATCHED and updates order status', async () => {
      const readyDispatch = {
        ...mockDispatch,
        status: DispatchStatus.READY,
      };

      const dispatched = {
        ...readyDispatch,
        status: DispatchStatus.DISPATCHED,
      };

      dispatchRepository.findDispatchById.mockResolvedValue(readyDispatch);
      dispatchRepository.updateDispatchStatus.mockResolvedValue(dispatched);

      await expect(
        service.updateDispatchStatus('dispatch-1', {
          status: DispatchStatus.DISPATCHED,
        }),
      ).resolves.toEqual(dispatched);

      expect(dispatchRepository.updateRelatedOrderStatus).toHaveBeenCalledWith(
        'order-1',
        OrderStatus.DISPATCHED,
      );
    });

    it('allows transition from DISPATCHED to DELIVERED and updates order status', async () => {
      const dispatched = {
        ...mockDispatch,
        status: DispatchStatus.DISPATCHED,
      };

      const delivered = {
        ...dispatched,
        status: DispatchStatus.DELIVERED,
      };

      dispatchRepository.findDispatchById.mockResolvedValue(dispatched);
      dispatchRepository.updateDispatchStatus.mockResolvedValue(delivered);

      await expect(
        service.updateDispatchStatus('dispatch-1', {
          status: DispatchStatus.DELIVERED,
        }),
      ).resolves.toEqual(delivered);

      expect(dispatchRepository.updateRelatedOrderStatus).toHaveBeenCalledWith(
        'order-1',
        OrderStatus.DELIVERED,
      );
    });

    it('rejects invalid status transitions', async () => {
      dispatchRepository.findDispatchById.mockResolvedValue(mockDispatch);

      await expect(
        service.updateDispatchStatus('dispatch-1', {
          status: DispatchStatus.DELIVERED,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(dispatchRepository.updateDispatchStatus).not.toHaveBeenCalled();
    });

    it('rejects dispatch when packaging is not packed', async () => {
      const readyDispatch = {
        ...mockDispatch,
        status: DispatchStatus.READY,
        order: {
          ...confirmedPackedOrder,
          packaging: {
            status: PackagingStatus.PENDING,
          },
        },
      };

      dispatchRepository.findDispatchById.mockResolvedValue(readyDispatch);

      await expect(
        service.updateDispatchStatus('dispatch-1', {
          status: DispatchStatus.DISPATCHED,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(dispatchRepository.updateDispatchStatus).not.toHaveBeenCalled();
    });
  });
});
