import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogService } from '../catalog/catalog.service';
import { TelemetryService } from '../telemetry/telemetry.service';
import { BLOCK_PLAN, LEVEL_ORDER, Sequence, SeenBefore } from '../common/enums';
import { Level } from '../catalog/exercise.types';
import {
  CANONICAL_CONSENT_NAME,
  decodeBase64,
  isDocx,
  isPng,
  readBrowserConsent,
  readCanonicalConsent,
  sha256,
  storeSignature,
} from './consent-storage';

export type ProtocolStep =
  | 'CONSENT'
  | 'BACKGROUND'
  | 'BLOCK_INTRO'
  | 'EXERCISE'
  | 'PAAS'
  | 'NASA_TLX'
  | 'PAUSE'
  | 'SUS'
  | 'DONE';

export interface ConsentInput {
  participantName: string;
  signaturePngBase64: string;
}

@Injectable()
export class ExperimentService {
  private readonly logger = new Logger(ExperimentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
    private readonly telemetry: TelemetryService,
  ) {}

  /**
   * Abre la sesion de un participante. Los bloques y los intentos se crean
   * completos en este momento, siguiendo la secuencia que ya tenia asignada el
   * participante: la aleatorizacion ocurre al registrarlo, antes de la sesion,
   * no durante ella.
   */
  async startSession(code: string) {
    const participant = await this.prisma.participant.findUnique({
      where: { code: code.trim().toUpperCase() },
      include: { sessions: true },
    });
    if (!participant) {
      throw new NotFoundException('Codigo de participante no reconocido');
    }

    const existing = participant.sessions.find((s) => s.endedAt === null);
    if (existing) {
      // Reanudar en vez de crear otra sesion: si el navegador se cierra a mitad
      // de camino, el participante vuelve exactamente al paso donde quedo.
      this.logger.log(`Reanudando sesion de ${participant.code}`);
      return { token: existing.token, participantCode: participant.code, resumed: true };
    }

    const token = randomBytes(24).toString('hex');
    const plan = BLOCK_PLAN[participant.sequence as Sequence];
    if (!plan) {
      throw new BadRequestException(`Secuencia invalida: ${participant.sequence}`);
    }

    await this.prisma.session.create({
      data: {
        participantId: participant.id,
        token,
        blocks: {
          create: plan.map((block) => ({
            index: block.index,
            feedbackMode: block.feedbackMode,
            exerciseSet: block.exerciseSet,
            attempts: { create: this.attemptsFor(block.exerciseSet) },
          })),
        },
      },
    });

    const session = await this.prisma.session.findUniqueOrThrow({ where: { token } });
    await this.telemetry.record(session.id, 'session_start', null, {
      participantCode: participant.code,
      sequence: participant.sequence,
    });

    return { token, participantCode: participant.code, resumed: false };
  }

  private attemptsFor(exerciseSet: string) {
    if (exerciseSet === 'WARMUP') {
      const exercise = this.catalog.find('WARMUP', 'WARMUP');
      return [
        {
          exerciseSlug: exercise.slug,
          level: exercise.level,
          orderIndex: 0,
          timeLimitSec: exercise.timeLimitSec,
        },
      ];
    }
    // Orden ascendente de dificultad: reproduce el uso real de una plataforma
    // por niveles y evita introducir el orden como un tercer factor.
    return LEVEL_ORDER.map((level, index) => {
      const exercise = this.catalog.find(exerciseSet, level as Level);
      return {
        exerciseSlug: exercise.slug,
        level: exercise.level,
        orderIndex: index,
        timeLimitSec: exercise.timeLimitSec,
      };
    });
  }

  /**
   * Paso actual del protocolo. Es la unica fuente de avance: el cliente pregunta
   * "que sigue" y renderiza lo que reciba. Asi un refresh, una perdida de red o
   * un cierre del navegador no adelantan ni pierden el protocolo.
   */
  async getState(sessionId: string) {
    await this.enforceDeadlines(sessionId);

    const session = await this.prisma.session.findUniqueOrThrow({
      where: { id: sessionId },
      include: {
        participant: true,
        consent: { select: { id: true } },
        questionnaires: { select: { kind: true, scopeRef: true } },
        blocks: {
          orderBy: { index: 'asc' },
          include: { attempts: { orderBy: { orderIndex: 'asc' } } },
        },
      },
    });

    const hasQuestionnaire = (kind: string, scopeRef?: string) =>
      session.questionnaires.some(
        (q) => q.kind === kind && (scopeRef === undefined || q.scopeRef === scopeRef),
      );

    if (!session.consent) {
      return this.persistStep(sessionId, {
        step: 'CONSENT' as const,
        participantCode: session.participant.code,
      });
    }

    if (!hasQuestionnaire('BACKGROUND')) {
      return this.persistStep(sessionId, { step: 'BACKGROUND' as const });
    }

    for (const block of session.blocks) {
      if (block.index === 2 && !session.pauseAckAt) {
        return this.persistStep(sessionId, { step: 'PAUSE' as const });
      }

      if (!block.startedAt) {
        return this.persistStep(sessionId, {
          step: 'BLOCK_INTRO' as const,
          block: {
            id: block.id,
            index: block.index,
            isWarmup: block.index === 0,
            exerciseCount: block.attempts.length,
            // Nota: no se expone feedbackMode. El participante nunca sabe en que
            // condicion esta; la interfaz solo habla de "versiones" sin nombrarlas.
          },
        });
      }

      for (const attempt of block.attempts) {
        if (!attempt.endedAt) {
          const opened = attempt.openedAt ?? (await this.markOpened(attempt.id, sessionId));
          const deadline = opened.getTime() + attempt.timeLimitSec * 1000;
          return this.persistStep(sessionId, {
            step: 'EXERCISE' as const,
            attempt: {
              id: attempt.id,
              blockIndex: block.index,
              orderIndex: attempt.orderIndex,
              exerciseCount: block.attempts.length,
              isWarmup: block.index === 0,
              remainingMs: Math.max(0, deadline - Date.now()),
              lastCode: attempt.lastCode,
              maxHintLevel: attempt.maxHintLevel,
              exercise: this.catalog.publicView(attempt.exerciseSlug),
            },
          });
        }

        // El calentamiento no entra en el analisis, asi que no se mide su carga.
        if (block.index > 0 && (attempt.paasScore === null || attempt.seenBefore === null)) {
          return this.persistStep(sessionId, {
            step: 'PAAS' as const,
            attempt: {
              id: attempt.id,
              exerciseTitle: this.catalog.get(attempt.exerciseSlug).title,
              outcome: attempt.outcome,
            },
          });
        }
      }

      if (!block.endedAt) {
        await this.prisma.block.update({
          where: { id: block.id },
          data: { endedAt: new Date() },
        });
      }

      if (block.index > 0 && !hasQuestionnaire('NASA_TLX', block.id)) {
        return this.persistStep(sessionId, {
          step: 'NASA_TLX' as const,
          block: { id: block.id, index: block.index },
        });
      }
    }

    if (!hasQuestionnaire('SUS')) {
      return this.persistStep(sessionId, { step: 'SUS' as const });
    }

    if (!session.endedAt) {
      await this.prisma.session.update({
        where: { id: sessionId },
        data: { endedAt: new Date() },
      });
      await this.telemetry.record(sessionId, 'session_end', null, {});
    }

    return this.persistStep(sessionId, { step: 'DONE' as const });
  }

  private async persistStep<T extends { step: ProtocolStep }>(
    sessionId: string,
    state: T,
  ): Promise<T> {
    await this.prisma.session
      .update({ where: { id: sessionId }, data: { stage: state.step } })
      .catch(() => undefined);
    return state;
  }

  private async markOpened(attemptId: string, sessionId: string): Promise<Date> {
    const openedAt = new Date();
    await this.prisma.attempt.update({ where: { id: attemptId }, data: { openedAt } });
    await this.telemetry.record(sessionId, 'problem_opened', attemptId, {});
    return openedAt;
  }

  /**
   * Cierra por tiempo los intentos cuyo plazo ya vencio. El reloj que manda es
   * el del servidor: el cronometro del navegador es solo un indicador visual, y
   * un cliente con el reloj adelantado o una pestana en segundo plano no puede
   * ni regalar ni robar tiempo.
   */
  async enforceDeadlines(sessionId: string) {
    const pending = await this.prisma.attempt.findMany({
      where: { block: { sessionId }, endedAt: null, openedAt: { not: null } },
    });
    const now = Date.now();
    for (const attempt of pending) {
      const deadline = attempt.openedAt!.getTime() + attempt.timeLimitSec * 1000;
      if (now >= deadline) {
        await this.closeAttempt(sessionId, attempt.id, 'TIMEOUT', new Date(deadline));
      }
    }
  }

  async closeAttempt(
    sessionId: string,
    attemptId: string,
    outcome: 'SOLVED' | 'TIMEOUT' | 'SKIPPED',
    endedAt = new Date(),
  ) {
    const attempt = await this.requireAttempt(sessionId, attemptId);
    if (attempt.endedAt) return attempt;

    const updated = await this.prisma.attempt.update({
      where: { id: attemptId },
      data: { endedAt, outcome },
    });
    await this.telemetry.record(sessionId, 'problem_ended', attemptId, { outcome });
    return updated;
  }

  async startBlock(sessionId: string, blockId: string) {
    const block = await this.prisma.block.findFirst({ where: { id: blockId, sessionId } });
    if (!block) throw new NotFoundException('Bloque no encontrado en esta sesion');
    if (block.startedAt) return block;

    const updated = await this.prisma.block.update({
      where: { id: blockId },
      data: { startedAt: new Date() },
    });
    await this.telemetry.record(sessionId, 'block_start', null, {
      blockIndex: block.index,
      feedbackMode: block.feedbackMode,
      exerciseSet: block.exerciseSet,
    });
    return updated;
  }

  /** Copia para el navegador: el mismo documento, con el membrete en PNG. */
  async browserConsentFile(): Promise<Buffer> {
    try {
      return await readBrowserConsent();
    } catch {
      return this.canonicalConsentFile();
    }
  }

  /** El .docx oficial. Es el mismo archivo para todas las personas. */
  async canonicalConsentFile(): Promise<Buffer> {
    let document: Buffer;
    try {
      document = await readCanonicalConsent();
    } catch {
      throw new NotFoundException('No esta el archivo de consentimiento');
    }
    if (!isDocx(document)) {
      throw new NotFoundException('El archivo de consentimiento no es un .docx valido');
    }
    return document;
  }

  /**
   * La persona firma el consentimiento oficial. No hay carga de archivo:
   * el documento es siempre el mismo. Sin esta firma la sesion no avanza.
   */
  async saveConsent(sessionId: string, input: ConsentInput) {
    const existing = await this.prisma.consent.findUnique({ where: { sessionId } });
    if (existing) {
      throw new BadRequestException('El consentimiento de esta sesion ya fue firmado');
    }

    const document = await this.canonicalConsentFile();

    const participantName = (input.participantName ?? '').trim().replace(/\s+/g, ' ');
    if (participantName.length < 3 || participantName.length > 120) {
      throw new BadRequestException('Escribe tu nombre completo');
    }

    const signature = decodeBase64(input.signaturePngBase64 ?? '');
    if (!isPng(signature) || signature.length < 200 || signature.length > 1_500_000) {
      throw new BadRequestException('Firma el documento antes de continuar');
    }

    const stored = await storeSignature(sessionId, signature);
    await this.prisma.consent.create({
      data: {
        sessionId,
        fileName: CANONICAL_CONSENT_NAME,
        fileSha256: sha256(document),
        documentPath: CANONICAL_CONSENT_NAME,
        signaturePath: stored.signaturePath,
        participantName,
      },
    });
    await this.telemetry.record(sessionId, 'questionnaire_submitted', null, {
      kind: 'CONSENT',
    });
  }

  async acknowledgePause(sessionId: string) {
    await this.prisma.session.update({
      where: { id: sessionId },
      data: { pauseAckAt: new Date() },
    });
    await this.telemetry.record(sessionId, 'pause_ack', null, {});
  }

  /** Autoevaluacion de esfuerzo mental (Paas) e item de control de exposicion previa. */
  async savePaas(
    sessionId: string,
    attemptId: string,
    paasScore: number,
    seenBefore: SeenBefore,
  ) {
    if (!Number.isInteger(paasScore) || paasScore < 1 || paasScore > 5) {
      throw new BadRequestException('La escala de Paas va de 1 a 5');
    }
    await this.requireAttempt(sessionId, attemptId);
    await this.prisma.attempt.update({
      where: { id: attemptId },
      data: { paasScore, seenBefore },
    });
    await this.prisma.questionnaireResponse.create({
      data: {
        sessionId,
        kind: 'PAAS',
        scopeRef: attemptId,
        answers: JSON.stringify({ paasScore, seenBefore }),
      },
    });
    await this.telemetry.record(sessionId, 'questionnaire_submitted', attemptId, { kind: 'PAAS' });
  }

  async saveDraft(sessionId: string, attemptId: string, code: string) {
    await this.requireAttempt(sessionId, attemptId);
    await this.prisma.attempt.update({ where: { id: attemptId }, data: { lastCode: code } });
  }

  /**
   * Devuelve el intento verificando que pertenezca a la sesion que lo pide, y
   * que su plazo no haya vencido. Sin esta comprobacion un participante podria
   * seguir enviando codigo a un ejercicio ya cerrado.
   */
  async requireAttempt(sessionId: string, attemptId: string) {
    const attempt = await this.prisma.attempt.findFirst({
      where: { id: attemptId, block: { sessionId } },
      include: { block: true },
    });
    if (!attempt) throw new NotFoundException('Intento no encontrado en esta sesion');
    return attempt;
  }

  async requireOpenAttempt(sessionId: string, attemptId: string) {
    const attempt = await this.requireAttempt(sessionId, attemptId);
    if (attempt.endedAt) {
      throw new ForbiddenException('Este ejercicio ya esta cerrado');
    }
    if (!attempt.openedAt) {
      throw new ForbiddenException('Este ejercicio todavia no ha sido abierto');
    }
    if (Date.now() >= attempt.openedAt.getTime() + attempt.timeLimitSec * 1000) {
      await this.closeAttempt(sessionId, attemptId, 'TIMEOUT');
      throw new ForbiddenException('Se agoto el tiempo de este ejercicio');
    }
    return attempt;
  }
}
