import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogService } from '../catalog/catalog.service';
import { BLOCK_PLAN, SEQUENCES, Sequence } from '../common/enums';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
  ) {}

  /**
   * Registra un participante y le asigna la secuencia.
   *
   * La asignacion es aleatoria pero BALANCEADA: se elige la secuencia que tenga
   * menos participantes y solo se sortea cuando ambas van empatadas. Con N
   * pequeno, un sorteo puramente aleatorio puede dejar 8 participantes en una
   * secuencia y 4 en la otra, lo que destruye el contrabalanceo; forzar el
   * balance es mas importante que la aleatoriedad pura.
   */
  async createParticipant(input: { code?: string; isPilot?: boolean; notes?: string }) {
    const code = (input.code?.trim() || (await this.nextCode(input.isPilot ?? false))).toUpperCase();

    const existing = await this.prisma.participant.findUnique({ where: { code } });
    if (existing) throw new BadRequestException(`El codigo ${code} ya existe`);

    const sequence = await this.assignSequence(input.isPilot ?? false);

    return this.prisma.participant.create({
      data: {
        code,
        sequence,
        isPilot: input.isPilot ?? false,
        notes: input.notes,
      },
    });
  }

  private async nextCode(isPilot: boolean): Promise<string> {
    const prefix = isPilot ? 'PILOT' : 'P';
    const existing = await this.prisma.participant.findMany({
      where: { isPilot },
      select: { code: true },
    });
    const used = new Set(existing.map((p) => p.code));
    for (let i = 1; i <= 999; i++) {
      const candidate = `${prefix}${String(i).padStart(2, '0')}`;
      if (!used.has(candidate)) return candidate;
    }
    throw new BadRequestException('No hay codigos disponibles');
  }

  private async assignSequence(isPilot: boolean): Promise<Sequence> {
    const counts = await Promise.all(
      SEQUENCES.map(async (sequence) => ({
        sequence,
        count: await this.prisma.participant.count({ where: { sequence, isPilot } }),
      })),
    );
    const min = Math.min(...counts.map((c) => c.count));
    const candidates = counts.filter((c) => c.count === min).map((c) => c.sequence);
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  /** Avance de todas las sesiones, para el panel del moderador. */
  async overview() {
    const participants = await this.prisma.participant.findMany({
      orderBy: [{ isPilot: 'asc' }, { code: 'asc' }],
      include: {
        sessions: {
          orderBy: { startedAt: 'desc' },
          include: {
            consent: { select: { signedAt: true } },
            blocks: {
              orderBy: { index: 'asc' },
              include: {
                attempts: {
                  orderBy: { orderIndex: 'asc' },
                  include: { submissions: { select: { verdict: true } } },
                },
              },
            },
          },
        },
      },
    });

    return participants.map((participant) => {
      const session = participant.sessions[0];
      return {
        code: participant.code,
        sequence: participant.sequence,
        isPilot: participant.isPilot,
        notes: participant.notes,
        session: session
          ? {
              id: session.id,
              stage: session.stage,
              startedAt: session.startedAt,
              endedAt: session.endedAt,
              consentSigned: Boolean(session.consent),
              blocks: session.blocks.map((block) => ({
                index: block.index,
                feedbackMode: block.feedbackMode,
                exerciseSet: block.exerciseSet,
                attempts: block.attempts.map((attempt) => ({
                  level: attempt.level,
                  exercise: this.catalog.get(attempt.exerciseSlug).title,
                  outcome: attempt.outcome,
                  submissions: attempt.submissions.length,
                  maxHintLevel: attempt.maxHintLevel,
                  paasScore: attempt.paasScore,
                })),
              })),
            }
          : null,
      };
    });
  }

  /** Resumen del diseno, para verificar el balance antes y durante la recoleccion. */
  async designSummary() {
    const bySequence = await Promise.all(
      SEQUENCES.map(async (sequence) => ({
        sequence,
        plan: BLOCK_PLAN[sequence],
        participants: await this.prisma.participant.count({
          where: { sequence, isPilot: false },
        }),
      })),
    );

    const completed = await this.prisma.session.count({
      where: { endedAt: { not: null }, participant: { isPilot: false } },
    });

    return {
      sequences: bySequence,
      completedSessions: completed,
      exercises: this.catalog.all().map((exercise) => ({
        slug: exercise.slug,
        set: exercise.set,
        level: exercise.level,
        pairKey: exercise.pairKey,
        title: exercise.title,
        timeLimitSec: exercise.timeLimitSec,
        totalTests: this.catalog.tests(exercise.slug).length,
        visibleTests: this.catalog.visibleTests(exercise.slug).length,
      })),
    };
  }

  async saveNotes(code: string, notes: string) {
    return this.prisma.participant.update({
      where: { code: code.toUpperCase() },
      data: { notes },
    });
  }
}
