import { Module } from '@nestjs/common';
import { ReportsController } from './controllers/reports.controller';
import { ReportsRepository } from './repositories/reports.repository';
import { ReportsService } from './services/reports.service';
import { ReportsExportService } from './services/reports-export.service';
import { ReportsPrintService } from './services/reports-print.service';

@Module({
  controllers: [ReportsController],
  providers: [
    ReportsService,
    ReportsRepository,
    ReportsExportService,
    ReportsPrintService,
  ],
  exports: [ReportsService, ReportsExportService, ReportsPrintService],
})
export class ReportsModule {}
