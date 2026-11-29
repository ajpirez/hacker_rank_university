import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TelemetryService } from '../telemetry/telemetry.service';
import {
  BACKGROUND_FIELDS,
  NASA_TLX_ITEMS,
  PAAS,
  SUS_ITEMS,
  scoreNasaTlx,
  scoreSus,
} from './instruments';

@Injectable()
export class QuestionnairesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly telemetry: TelemetryService,
  ) {}

  /** Definiciones que el frontend renderiza. */
  definitions() {
    return {
      background: BACKGROUND_FIELDS,
      paas: PAAS,
      nasaTlx: NASA_TLX_ITEMS,
      sus: SUS_ITEMS,
    };
  }

  async saveBackground(sessionId: string, answers: Record<string, unknown>) {
    const missing = BACKGROUND_FIELDS.filter(
      (f) => !('optional' in f && f.optional) && isBlank(answers?.[f.id]),
    ).map((f) => f.id);
    if (missing.length > 0) {
      throw new BadRequestException(`Faltan respuestas: ${missing.join(', ')}`);
    }
    return this.save(sessionId, 'BACKGROUND', null, answers, null);
  }

  async saveNasaTlx(sessionId: string, blockId: string, answers: Record<string, number>) {
    const block = await this.prisma.block.findFirst({ where: { id: blockId, sessionId } });
    if (!block) throw new BadRequestException('Bloque no encontrado en esta sesion');

    const score = scoreNasaTlx(answers);
    if (score === null) {
      throw new BadRequestException('Cada subescala del NASA-TLX debe ser un entero de 0 a 20');
    }
    return this.save(sessionId, 'NASA_TLX', blockId, answers, score);
  }

  async saveSus(sessionId: string, answers: Record<string, number>) {
    const score = scoreSus(answers);
    if (score === null) {
      throw new BadRequestException('Cada item del SUS debe ser un entero de 1 a 5');
    }
    return this.save(sessionId, 'SUS', null, answers, score);
  }

  /** Notas de la entrevista de cierre, capturadas por el moderador. */
  async saveInterview(sessionId: string, notes: Record<string, unknown>) {
    return this.save(sessionId, 'INTERVIEW', null, notes, null);
  }

  private async save(
    sessionId: string,
    kind: string,
    scopeRef: string | null,
    answers: Record<string, unknown>,
    score: number | null,
  ) {
    const existing = await this.prisma.questionnaireResponse.findFirst({
      where: { sessionId, kind, scopeRef },
    });
    // Idempotente: si el participante reenvia el formulario (doble click, refresh)
    // se actualiza la respuesta en vez de duplicar la fila, porque la maquina de
    // estados usa la existencia de estas filas para decidir el paso siguiente.
    const data = {
      sessionId,
      kind,
      scopeRef,
      answers: JSON.stringify({ ...answers, ...(score !== null ? { _score: score } : {}) }),
    };
    const row = existing
      ? await this.prisma.questionnaireResponse.update({ where: { id: existing.id }, data })
      : await this.prisma.questionnaireResponse.create({ data });

    await this.telemetry.record(sessionId, 'questionnaire_submitted', null, { kind, score });
    return { id: row.id, score };
  }
}

function isBlank(value: unknown): boolean {
  return value === undefined || value === null || value === '';
}
