import { Module } from '@nestjs/common';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';
import { ExportService } from '../export/export.service';
import { MetricsService } from '../export/metrics.service';

@Module({
  controllers: [AdminController],
  providers: [AdminService, ExportService, MetricsService],
  exports: [ExportService, MetricsService],
})
export class AdminModule {}
