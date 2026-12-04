import { NotFoundException } from '@nestjs/common';
import { CustomersService } from './customers.service';
import { CustomerRepository } from '../repositories/customer.repository';

describe('CustomersService - Customer History', () => {
  let service: CustomersService;
  let repository: {
    findCustomerHistory: jest.Mock;
  };

  beforeEach(() => {
    repository = {
      findCustomerHistory: jest.fn(),
    };

    service = new CustomersService(repository as unknown as CustomerRepository);
  });

  it('returns customer history when the customer exists', async () => {
    const history = {
      id: 'customer-1',
      customerName: 'Test Customer',
      orders: [
        {
          id: 'order-1',
          items: [],
          payment: null,
        },
      ],
    };

    repository.findCustomerHistory.mockResolvedValue(history);

    await expect(service.getCustomerHistory('customer-1')).resolves.toEqual(
      history,
    );

    expect(repository.findCustomerHistory).toHaveBeenCalledWith('customer-1');
  });

  it('throws NotFoundException when the customer does not exist', async () => {
    repository.findCustomerHistory.mockResolvedValue(null);

    await expect(
      service.getCustomerHistory('missing-id'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
