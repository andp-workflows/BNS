import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CustomersController } from './controllers/customers.controller';
import { CustomerRepository } from './repositories/customer.repository';
import { CustomersService } from './services/customers.service';

@Module({
  controllers: [CustomersController],
  providers: [PrismaService, CustomerRepository, CustomersService],
  exports: [CustomerRepository, CustomersService],
})
export class CustomersModule {}
