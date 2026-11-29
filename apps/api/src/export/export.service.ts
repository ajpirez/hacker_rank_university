import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MetricsService } from './metrics.service';

@Injectable()
export class ExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly metrics: MetricsService,
  ) {}

  /**
   * Conjunto completo de archivos del estudio.
   *
   * `attempts` es la tabla principal del analisis (una fila por celda del
   * diseno). Las demas son los datos en bruto que permiten auditar o recalcular
   * cualquier metrica sin volver a recolectar.
   */
  async dataset(includePilot = false) {
    const [attempts, sessions, submissions, events, questionnaires, consents ] = await Promise.all([
      this.metrics.attemptRows(includePilot),
      this.metrics.sessionRows(includePilot),
      this.submissionRows(includePilot),
      this.eventRows(includePilot),
      this.questionnaireRows(includePilot),
      this.consentRows(includePilot),
    ]);

    return {
      attempts,
      sessions,
      submissions,
      events,
      questionnaires,
      consents,
    };
  }

  /** Una sola tabla del dataset, por nombre. Devuelve null si no existe. */
  async table(
    name: string,
    includePilot = false,
  ): Promise<{ rows: Record<string, unknown>[]; available: string[] } | { available: string[] }> {
    const dataset = await this.dataset(includePilot);
    const available = Object.keys(dataset);
    if (!available.includes(name)) return { available };
    return {
      rows: dataset[name as keyof typeof dataset] as unknown as Record<string, unknown>[],
      available,
    };
  }

  private async submissionRows(includePilot: boolean) {
    const rows = await this.prisma.submission.findMany({
      where: pilotFilter(includePilot, 'attempt.block.session.participant'),
      include: { attempt: { include: { block: { include: { session: { include: { participant: true } } } } } } },
      orderBy: { createdAt: 'asc' },
    });

    return rows.map((s) => ({
      participant_code: s.attempt.block.session.participant.code,
      block_index: s.attempt.block.index,
      feedback_mode: s.attempt.block.feedbackMode,
      level: s.attempt.level,
      exercise_slug: s.attempt.exerciseSlug,
      attempt_no: s.attemptNo,
      verdict: s.verdict,
      tests_passed: s.testsPassed,
      tests_total: s.testsTotal,
      error_class: s.errorClass,
      hint_level: s.hintLevel,
      runtime_ms: s.runtimeMs,
      judge_ms: s.judgeMs,
      /** Segundos desde que se abrio el ejercicio hasta este envio. */
      seconds_since_open: s.attempt.openedAt
        ? Math.round((s.createdAt.getTime() - s.attempt.openedAt.getTime()) / 1000)
        : null,
      created_at: s.createdAt.toISOString(),
      code_length: s.code.length,
      code: s.code,
    }));
  }

  private async eventRows(includePilot: boolean) {
    const rows = await this.prisma.telemetryEvent.findMany({
      where: pilotFilter(includePilot, 'session.participant'),
      include: { session: { include: { participant: true } } },
      orderBy: { serverTs: 'asc' },
    });

    return rows.map((e) => ({
      participant_code: e.session.participant.code,
      attempt_id: e.attemptId,
      type: e.type,
      server_ts: e.serverTs.toISOString(),
      client_ts: e.clientTs?.toISOString() ?? null,
      payload: e.payload,
    }));
  }

  /**
   * Identidad del consentimiento, separada de attempts.csv.
   * Este archivo junta el codigo con el nombre: no mezclarlo con el analisis.
   */
  private async consentRows(includePilot: boolean) {
    const rows = await this.prisma.consent.findMany({
      where: pilotFilter(includePilot, 'session.participant'),
      include: { session: { include: { participant: true } } },
      orderBy: { signedAt: 'asc' },
    });

    return rows.map((consent) => ({
      participant_code: consent.session.participant.code,
      signed_at: consent.signedAt.toISOString(),
      file_name: consent.fileName,
      file_sha256: consent.fileSha256,
      participant_name: consent.participantName,
      document_path: consent.documentPath,
      signature_path: consent.signaturePath,
    }));
  }

  private async questionnaireRows(includePilot: boolean) {
    const rows = await this.prisma.questionnaireResponse.findMany({
      where: pilotFilter(includePilot, 'session.participant'),
      include: { session: { include: { participant: true } } },
      orderBy: { createdAt: 'asc' },
    });

    return rows.map((q) => ({
      participant_code: q.session.participant.code,
      kind: q.kind,
      scope_ref: q.scopeRef,
      created_at: q.createdAt.toISOString(),
      answers: q.answers,
    }));
  }
}

/**
 * Los participantes del piloto quedan fuera por defecto: calibraron los niveles
 * y los limites de tiempo, asi que sus datos no son comparables con los del
 * estudio y no deben entrar en el analisis.
 */
function pilotFilter(includePilot: boolean, path: string): any {
  if (includePilot) return {};
  const parts = path.split('.');
  let filter: any = { isPilot: false };
  for (const part of parts.reverse()) filter = { [part]: filter };
  return filter;
}

/** Serializa a CSV con comillas segun RFC 4180. */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return '';
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const lines = [columns.join(',')];
  for (const row of rows) {
    lines.push(columns.map((column) => csvCell(row[column])).join(','));
  }
  return `${lines.join('\n')}\n`;
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
