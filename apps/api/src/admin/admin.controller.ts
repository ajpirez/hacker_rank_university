import { Body, Controller, Get, Param, Post, Put, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { AdminGuard } from '../auth/admin.guard';
import { AdminService } from './admin.service';
import { ExportService, toCsv } from '../export/export.service';

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly exports: ExportService,
  ) {}

  @Post('participants')
  createParticipant(@Body() body: { code?: string; isPilot?: boolean; notes?: string }) {
    return this.admin.createParticipant(body ?? {});
  }

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @Get('design')
  design() {
    return this.admin.designSummary();
  }

  @Put('participants/:code/notes')
  saveNotes(@Param('code') code: string, @Body() body: { notes: string }) {
    return this.admin.saveNotes(code, body?.notes ?? '');
  }

  @Get('export.json')
  exportJson(@Query('includePilot') includePilot?: string) {
    return this.exports.dataset(includePilot === 'true');
  }

  /**
   * Exporta un archivo CSV por tabla. `attempts` es la tabla principal del
   * analisis; el resto permite auditar o recalcular cualquier metrica.
   */
  @Get('export/:table.csv')
  async exportCsv(
    @Param('table') table: string,
    @Res() res: Response,
    @Query('includePilot') includePilot?: string,
  ) {
    const result = await this.exports.table(table, includePilot === 'true');

    if (!('rows' in result)) {
      res.status(404).json({
        message: `Tabla desconocida: ${table}`,
        available: result.available,
      });
      return;
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${table}.csv"`);
    // BOM para que Excel en Windows respete UTF-8 al abrir el archivo.
    res.send(`\uFEFF${toCsv(result.rows)}`);
  }
}
