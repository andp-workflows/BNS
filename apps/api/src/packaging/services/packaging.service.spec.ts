import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, PackagingStatus } from '@prisma/client';
import { PackagingService } from './packaging.service';
import { PackagingRepository } from '../repositories/packaging.repository';

describe('PackagingService', () => {
  let service: PackagingService;

  const packagingRepository = {
    create: jest.fn(),
    findAll: jest.fn(),
    findById: jest.fn(),
    findByOrderId: jest.fn(),
    updateStatus: jest.fn(),
    findOrderForPackaging: jest.fn(),
    countStockSales: jest.fn(),
    packWithStock: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new PackagingService(
      packagingRepository as unknown as PackagingRepository,
    );
  });

  const validDto = {
    orderId: 'order-1',
    notes: 'Ready for packing',
  };

  const confirmedOrder = {
    id: 'order-1',
    status: OrderStatus.CONFIRMED,
    orderType: 'DIRECT',
    customerId: 'customer-1',
    items: [
      {
        productId: 'product-1',
        quantity: 3,
        product: { productName: 'Test Oil', variantOrSize: '25g' },
      },
    ],
  };

  const mockPackaging = {
    id: 'packaging-1',
    orderId: 'order-1',
    status: PackagingStatus.PENDING,
    order: confirmedOrder,
  };

  describe('create', () => {
    it('creates packaging for a confirmed order', async () => {
      packagingRepository.findByOrderId.mockResolvedValue(null);
      packagingRepository.findOrderForPackaging.mockResolvedValue(
        confirmedOrder,
      );
      packagingRepository.create.mockResolvedValue(mockPackaging);

      await expect(service.create(validDto)).resolves.toEqual(mockPackaging);

      expect(packagingRepository.create).toHaveBeenCalledWith({
        order: {
          connect: {
            id: 'order-1',
          },
        },
        notes: 'Ready for packing',
      });
    });

    it('rejects duplicate packaging for the same order', async () => {
      packagingRepository.findByOrderId.mockResolvedValue(mockPackaging);

      await expect(service.create(validDto)).rejects.toBeInstanceOf(
        ConflictException,
      );

      expect(packagingRepository.findOrderForPackaging).not.toHaveBeenCalled();

      expect(packagingRepository.create).not.toHaveBeenCalled();
    });

    it('rejects when the order does not exist', async () => {
      packagingRepository.findByOrderId.mockResolvedValue(null);
      packagingRepository.findOrderForPackaging.mockResolvedValue(null);

      await expect(service.create(validDto)).rejects.toBeInstanceOf(
        NotFoundException,
      );

      expect(packagingRepository.create).not.toHaveBeenCalled();
    });

    it('rejects packaging for an unconfirmed order', async () => {
      packagingRepository.findByOrderId.mockResolvedValue(null);
      packagingRepository.findOrderForPackaging.mockResolvedValue({
        id: 'order-1',
        status: OrderStatus.PENDING,
      });

      await expect(service.create(validDto)).rejects.toBeInstanceOf(
        BadRequestException,
      );

      expect(packagingRepository.create).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('returns all packaging records', async () => {
      const records = [mockPackaging];
      packagingRepository.findAll.mockResolvedValue(records);

      await expect(service.findAll()).resolves.toEqual(records);
    });
  });

  describe('findOne', () => {
    it('returns packaging when it exists', async () => {
      packagingRepository.findById.mockResolvedValue(mockPackaging);

      await expect(service.findOne('packaging-1')).resolves.toEqual(
        mockPackaging,
      );
    });

    it('throws when packaging does not exist', async () => {
      packagingRepository.findById.mockResolvedValue(null);

      await expect(service.findOne('missing-id')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('updateStatus', () => {
    it('refuses to pack an already packed order (no second deduction)', async () => {
      packagingRepository.findById.mockResolvedValue({
        ...mockPackaging,
        status: PackagingStatus.PACKED,
      });

      await expect(
        service.updateStatus('packaging-1', PackagingStatus.PACKED, 'user-1'),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(packagingRepository.packWithStock).not.toHaveBeenCalled();
    });

    it('throws when packaging does not exist', async () => {
      packagingRepository.findById.mockResolvedValue(null);

      await expect(
        service.updateStatus('missing-id', PackagingStatus.PACKED),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects invalid status transitions from PACKED to PENDING', async () => {
      packagingRepository.findById.mockResolvedValue({
        ...mockPackaging,
        status: PackagingStatus.PACKED,
      });

      await expect(
        service.updateStatus('packaging-1', PackagingStatus.PENDING),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(packagingRepository.updateStatus).not.toHaveBeenCalled();
    });

    it('returns existing packaging when status is already PENDING', async () => {
      packagingRepository.findById.mockResolvedValue(mockPackaging);

      await expect(
        service.updateStatus('packaging-1', PackagingStatus.PENDING),
      ).resolves.toEqual(mockPackaging);

      expect(packagingRepository.updateStatus).not.toHaveBeenCalled();
    });

    it('packs a confirmed order with batch lines (stock out in the repository)', async () => {
      const packed = { ...mockPackaging, status: PackagingStatus.PACKED };
      const lines = [
        { productId: 'product-1', batchId: 'batch-1', quantity: 2 },
        { productId: 'product-1', batchId: 'batch-2', quantity: 1 },
      ];
      packagingRepository.findById.mockResolvedValue(mockPackaging);
      packagingRepository.countStockSales.mockResolvedValue(0);
      packagingRepository.packWithStock.mockResolvedValue(packed);

      await expect(
        service.updateStatus(
          'packaging-1',
          PackagingStatus.PACKED,
          'user-1',
          lines,
        ),
      ).resolves.toEqual(packed);

      expect(packagingRepository.packWithStock).toHaveBeenCalledWith(
        expect.objectContaining({ packagingId: 'packaging-1', lines }),
      );
    });

    it('refuses lines that do not add up to the ordered quantity', async () => {
      packagingRepository.findById.mockResolvedValue(mockPackaging);

      await expect(
        service.updateStatus('packaging-1', PackagingStatus.PACKED, 'user-1', [
          { productId: 'product-1', batchId: 'batch-1', quantity: 2 },
        ]),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.updateStatus('packaging-1', PackagingStatus.PACKED, 'user-1'),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(packagingRepository.packWithStock).not.toHaveBeenCalled();
    });

    it('rejects packing when the order is not confirmed', async () => {
      packagingRepository.findById.mockResolvedValue({
        ...mockPackaging,
        order: {
          id: 'order-1',
          status: OrderStatus.PENDING,
        },
      });

      await expect(
        service.updateStatus('packaging-1', PackagingStatus.PACKED, 'user-1'),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(packagingRepository.packWithStock).not.toHaveBeenCalled();
    });
  });
});
