import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ExcelModule } from './excel/excel.module';
import { XlsxExportInterceptor } from './excel/xlsx-export.interceptor';
import configuration from './config/configuration';
import { envValidationSchema } from './config/env.validation';
import { HealthModule } from './health/health.module';
import { ProductsModule } from './products/products.module';
import { BatchesModule } from './batches/batches.module';
import { InventoryModule } from './inventory/inventory.module';
import { FarmerMarketModule } from './farmer-market/farmer-market.module';
import { CustomersModule } from './customers/customers.module';
import { OrdersModule } from './orders/orders.module';
import { PaymentModule } from './payment/payment.module';
import { InvoiceModule } from './invoice/invoice.module';
import { DispatchModule } from './dispatch/dispatch.module';
import { PackagingModule } from './packaging/packaging.module';
import { SalesModule } from './sales/sales.module';
import { ReportsModule } from './reports/reports.module';
import { AuditModule } from './audit/audit.module';
import { RawMaterialsModule } from './raw-materials/raw-materials.module';
import { SettingsModule } from './settings/settings.module';
import { WebsiteModule } from './website/website.module';
import { GlobalJwtAuthGuard } from './auth/guards/global-jwt-auth.guard';
import { RolesGuard } from './auth/guards/roles.guard';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      load: [configuration],
      validationSchema: envValidationSchema,
    }),

    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),
    PrismaModule,
    AuditModule,
    UsersModule,
    AuthModule,
    HealthModule,
    ProductsModule,
    BatchesModule,
    InventoryModule,
    FarmerMarketModule,
    CustomersModule,
    OrdersModule,
    PaymentModule,
    InvoiceModule,
    DispatchModule,
    PackagingModule,
    SalesModule,
    RawMaterialsModule,
    ReportsModule,
    SettingsModule,
    WebsiteModule,
    ExcelModule,
  ],
  controllers: [],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: GlobalJwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    // TASK-21 WP-D: any CSV export answers as .xlsx when the caller accepts it.
    {
      provide: APP_INTERCEPTOR,
      useClass: XlsxExportInterceptor,
    },
  ],
})
export class AppModule {}
