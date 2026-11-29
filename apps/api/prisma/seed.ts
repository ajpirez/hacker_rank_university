import { PrismaClient } from '@prisma/client';

/**
 * Registra los participantes del piloto y del estudio con las secuencias ya
 * asignadas de forma balanceada y alternada.
 *
 * La lista de aleatorizacion se prepara ANTES de la recoleccion (paso 0.3 del
 * protocolo). Alternar SEC_A / SEC_B garantiza el balance exacto del
 * contrabalanceo incluso si algun participante no se presenta.
 */

const prisma = new PrismaClient();

const PILOT_COUNT = 2;
const STUDY_COUNT = 12;

async function main() {
  const rows: { code: string; sequence: string; isPilot: boolean }[] = [];

  for (let i = 1; i <= PILOT_COUNT; i++) {
    rows.push({
      code: `PILOT${String(i).padStart(2, '0')}`,
      sequence: i % 2 === 1 ? 'SEC_A' : 'SEC_B',
      isPilot: true,
    });
  }

  for (let i = 1; i <= STUDY_COUNT; i++) {
    rows.push({
      code: `P${String(i).padStart(2, '0')}`,
      sequence: i % 2 === 1 ? 'SEC_A' : 'SEC_B',
      isPilot: false,
    });
  }

  for (const row of rows) {
    await prisma.participant.upsert({
      where: { code: row.code },
      update: {},
      create: row,
    });
  }

  const counts = await prisma.participant.groupBy({
    by: ['sequence', 'isPilot'],
    _count: { _all: true },
  });

  console.log(`Participantes registrados: ${rows.length}`);
  for (const c of counts) {
    console.log(
      `  ${c.sequence}${c.isPilot ? ' (piloto)' : '         '}: ${c._count._all}`,
    );
  }
  console.log('\nCodigos del estudio: P01..P12   |   Codigos del piloto: PILOT01, PILOT02');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
