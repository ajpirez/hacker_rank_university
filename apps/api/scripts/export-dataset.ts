/**
 * Exporta el dataset completo a ./exports como CSV (mas un JSON con todo).
 *
 * Uso:
 *   pnpm export                  # excluye a los participantes del piloto
 *   pnpm export -- --with-pilot  # los incluye
 */

import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { CatalogService } from '../src/catalog/catalog.service';
import { MetricsService } from '../src/export/metrics.service';
import { ExportService, toCsv } from '../src/export/export.service';
import { PrismaService } from '../src/prisma/prisma.service';

async function main() {
  const includePilot = process.argv.includes('--with-pilot');

  const prisma = new PrismaClient() as unknown as PrismaService;
  const catalog = new CatalogService();
  catalog.onModuleInit();
  const metrics = new MetricsService(prisma, catalog);
  const exportService = new ExportService(prisma, metrics);

  const dataset = await exportService.dataset(includePilot);

  const outDir = resolve(process.cwd(), '../../exports');
  await mkdir(outDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

  for (const [table, rows] of Object.entries(dataset)) {
    const file = join(outDir, `${table}.csv`);
    await writeFile(file, `\uFEFF${toCsv(rows as Record<string, unknown>[])}`, 'utf8');
    console.log(`${String(rows.length).padStart(6)} filas -> ${file}`);
  }

  const jsonFile = join(outDir, `dataset-${stamp}.json`);
  await writeFile(jsonFile, JSON.stringify(dataset, null, 2), 'utf8');
  console.log(`\nRespaldo completo -> ${jsonFile}`);
  console.log(
    includePilot
      ? '\nIncluye a los participantes del piloto: NO usar para el analisis principal.'
      : '\nExcluye a los participantes del piloto.',
  );

  await (prisma as unknown as PrismaClient).$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
