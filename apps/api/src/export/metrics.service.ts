import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogService } from '../catalog/catalog.service';
import { scoreNasaTlx, scoreSus } from '../questionnaires/instruments';
import { parseTelemetryPayload } from '../common/telemetry.types';

export interface AttemptRow {
  participant_code: string;
  sequence: string;
  is_pilot: number;
  block_index: number;
  feedback_mode: string;
  exercise_set: string;
  exercise_slug: string;
  level: string;
  pair_key: string;
  concept_family: string;
  time_limit_sec: number;
  outcome: string;
  /** VD3 a nivel de celda: 1 si se resolvio dentro del limite. */
  solved: number;
  /** 1 si el tiempo esta censurado por la derecha (no se resolvio). */
  censored: number;
  /** VD1: tiempo hasta la primera solucion correcta, descontando el juez. */
  ttfa_ms: number | null;
  /** Tiempo bruto sin descontar el juez, para poder auditar el calculo. */
  ttfa_raw_ms: number | null;
  judge_ms_total: number;
  /** VD2: envios hasta el primer aceptado (o total si no se resolvio). */
  n_submissions: number;
  /** VD5: calidad del primer intento, sin contaminar por la retroalimentacion. */
  first_submission_tests_passed_pct: number | null;
  first_submission_verdict: string | null;
  /** VD7: ejecuciones con casos visibles antes de resolver. */
  n_runs: number;
  /** VD6: tiempo con actividad de edicion efectiva. */
  active_edit_ms: number;
  idle_total_ms: number;
  focus_lost_ms: number;
  chars_added: number;
  chars_deleted: number;
  /** VD8: nivel maximo de pista alcanzado (0 en la condicion BIN). */
  max_hint_level: number;
  /** VD4: escala de esfuerzo mental de Paas (1-5). */
  paas_score: number | null;
  seen_before: string | null;
}

export interface SessionRow {
  participant_code: string;
  sequence: string;
  is_pilot: number;
  started_at: string;
  ended_at: string | null;
  completed: number;
  stage: string;
  /** VD9: puntaje SUS (0-100). No es un porcentaje; 68 es la referencia habitual. */
  sus_score: number | null;
  /** Indice NASA-TLX RAW (0-100): promedio de las seis marcas 0-20 convertidas (marca x 5). */
  nasa_tlx_block1: number | null;
  /** Indice NASA-TLX RAW (0-100): promedio de las seis marcas 0-20 convertidas (marca x 5). */
  nasa_tlx_block2: number | null;
  block1_feedback_mode: string | null;
  block2_feedback_mode: string | null;
  /** 1 si firmo el consentimiento oficial antes de los ejercicios. */
  consent_signed: number;
  [backgroundField: string]: unknown;
}

@Injectable()
export class MetricsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
  ) {}

  /**
   * Tabla larga lista para el analisis: una fila por celda del diseno, es decir
   * por (participante x condicion x nivel). El calentamiento se excluye porque
   * no forma parte del diseno.
   *
   * Todas las metricas se derivan aqui desde los eventos y envios en bruto, de
   * modo que corregir una formula no exija repetir ninguna sesion.
   */
  async attemptRows(includePilot = false): Promise<AttemptRow[]> {
    const sessions = await this.prisma.session.findMany({
      where: includePilot ? {} : { participant: { isPilot: false } },
      include: {
        participant: true,
        blocks: {
          orderBy: { index: 'asc' },
          include: {
            attempts: {
              orderBy: { orderIndex: 'asc' },
              include: { submissions: { orderBy: { attemptNo: 'asc' } } },
            },
          },
        },
      },
      orderBy: { startedAt: 'asc' },
    });

    const events = await this.prisma.telemetryEvent.findMany({
      where: { attemptId: { not: null } },
      select: { attemptId: true, type: true, payload: true },
    });
    const eventsByAttempt = groupBy(events, (e) => e.attemptId!);

    const rows: AttemptRow[] = [];

    for (const session of sessions) {
      for (const block of session.blocks) {
        if (block.index === 0) continue; // calentamiento

        for (const attempt of block.attempts) {
          const exercise = this.catalog.get(attempt.exerciseSlug);
          const submissions = attempt.submissions;
          const accepted = submissions.find((s) => s.verdict === 'ACCEPTED');

          // Envios que cuentan: hasta el aceptado inclusive. Si no hubo aceptado,
          // todos. Es la definicion operacional de VD2.
          const counted = accepted
            ? submissions.slice(0, submissions.findIndex((s) => s.id === accepted.id) + 1)
            : submissions;
          const judgeMsTotal = counted.reduce((sum, s) => sum + s.judgeMs, 0);

          let ttfaRaw: number | null = null;
          let ttfa: number | null = null;
          if (accepted && attempt.openedAt) {
            ttfaRaw = accepted.createdAt.getTime() - attempt.openedAt.getTime();
            // Se descuenta el tiempo que el juez tardo en responder: esa espera
            // es latencia de infraestructura, no tiempo de resolucion del
            // participante, y podria diferir entre condiciones.
            ttfa = Math.max(0, ttfaRaw - judgeMsTotal);
          } else {
            // Censura por la derecha en el limite del nivel. Se marca con
            // censored=1 para que el analisis no trate este valor como observado.
            ttfa = attempt.timeLimitSec * 1000;
          }

          const attemptEvents = eventsByAttempt.get(attempt.id) ?? [];
          const agg = aggregateEvents(attemptEvents);
          const first = submissions[0];

          rows.push({
            participant_code: session.participant.code,
            sequence: session.participant.sequence,
            is_pilot: session.participant.isPilot ? 1 : 0,
            block_index: block.index,
            feedback_mode: block.feedbackMode,
            exercise_set: block.exerciseSet,
            exercise_slug: attempt.exerciseSlug,
            level: attempt.level,
            pair_key: exercise.pairKey,
            concept_family: exercise.conceptFamily,
            time_limit_sec: attempt.timeLimitSec,
            outcome: attempt.outcome ?? 'UNFINISHED',
            solved: attempt.outcome === 'SOLVED' ? 1 : 0,
            censored: attempt.outcome === 'SOLVED' ? 0 : 1,
            ttfa_ms: ttfa,
            ttfa_raw_ms: ttfaRaw,
            judge_ms_total: judgeMsTotal,
            n_submissions: counted.length,
            first_submission_tests_passed_pct:
              first && first.testsTotal > 0
                ? round2((first.testsPassed / first.testsTotal) * 100)
                : null,
            first_submission_verdict: first?.verdict ?? null,
            n_runs: agg.runs,
            active_edit_ms: agg.activeEditMs,
            idle_total_ms: agg.idleMs,
            focus_lost_ms: agg.focusLostMs,
            chars_added: agg.charsAdded,
            chars_deleted: agg.charsDeleted,
            max_hint_level: attempt.maxHintLevel,
            paas_score: attempt.paasScore,
            seen_before: attempt.seenBefore,
          });
        }
      }
    }

    return rows;
  }

  /** Una fila por participante: covariables e instrumentos de sesion. */
  async sessionRows(includePilot = false): Promise<SessionRow[]> {
    const sessions = await this.prisma.session.findMany({
      where: includePilot ? {} : { participant: { isPilot: false } },
      include: {
        participant: true,
        questionnaires: true,
        consent: true,
        blocks: { orderBy: { index: 'asc' } },
      },
      orderBy: { startedAt: 'asc' },
    });

    return sessions.map((session) => {
      const background = parseAnswers(
        session.questionnaires.find((q) => q.kind === 'BACKGROUND')?.answers,
      );
      const sus = parseAnswers(session.questionnaires.find((q) => q.kind === 'SUS')?.answers);
      const block1 = session.blocks.find((b) => b.index === 1);
      const block2 = session.blocks.find((b) => b.index === 2);

      const tlxFor = (blockId?: string) => {
        if (!blockId) return null;
        const answers = parseAnswers(
          session.questionnaires.find((q) => q.kind === 'NASA_TLX' && q.scopeRef === blockId)
            ?.answers,
        );
        if (!answers) return null;
        const stored = answers._score;
        return typeof stored === 'number' ? round2(stored) : roundOrNull(scoreNasaTlx(answers));
      };

      const susScore = sus
        ? typeof sus._score === 'number'
          ? round2(sus._score)
          : roundOrNull(scoreSus(sus as Record<string, number>))
        : null;

      const row: SessionRow = {
        participant_code: session.participant.code,
        sequence: session.participant.sequence,
        is_pilot: session.participant.isPilot ? 1 : 0,
        started_at: session.startedAt.toISOString(),
        ended_at: session.endedAt?.toISOString() ?? null,
        completed: session.endedAt ? 1 : 0,
        stage: session.stage,
        sus_score: susScore,
        nasa_tlx_block1: tlxFor(block1?.id),
        nasa_tlx_block2: tlxFor(block2?.id),
        block1_feedback_mode: block1?.feedbackMode ?? null,
        block2_feedback_mode: block2?.feedbackMode ?? null,
        consent_signed: session.consent ? 1 : 0,
      };

      for (const [key, value] of Object.entries(background ?? {})) {
        if (key === '_score') continue;
        row[`bg_${key}`] = value;
      }
      return row;
    });
  }
}

interface RawEvent {
  type: string;
  payload: string;
}

function aggregateEvents(events: RawEvent[]) {
  let runs = 0;
  let activeEditMs = 0;
  let idleMs = 0;
  let focusLostMs = 0;
  let charsAdded = 0;
  let charsDeleted = 0;

  for (const event of events) {
    const payload = parseTelemetryPayload(event.type, event.payload);
    switch (event.type) {
      case 'run_clicked':
        runs += 1;
        break;
      case 'keystroke_batch':
        activeEditMs += numberOr(payload.windowMs, 0);
        charsAdded += numberOr(payload.charsAdded, 0);
        charsDeleted += numberOr(payload.charsDeleted, 0);
        break;
      case 'idle_gap':
        idleMs += numberOr(payload.durationMs, 0);
        break;
      case 'focus_lost':
        focusLostMs += numberOr(payload.durationMs, 0);
        break;
    }
  }

  return { runs, activeEditMs, idleMs, focusLostMs, charsAdded, charsDeleted };
}

function groupBy<T, K>(items: T[], key: (item: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

function safeParse(json: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function parseAnswers(json?: string): Record<string, any> | null {
  return json ? safeParse(json) : null;
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundOrNull(value: number | null): number | null {
  return value === null ? null : round2(value);
}
