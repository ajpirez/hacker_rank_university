import { createHash } from 'crypto';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogService } from '../catalog/catalog.service';
import { JudgeService } from '../judge/judge.service';
import { FeedbackService } from '../judge/feedback.service';
import { TelemetryService } from '../telemetry/telemetry.service';
import { ExperimentService } from '../experiment/experiment.service';
import { FeedbackMode } from '../common/enums';

const MAX_CODE_BYTES = 64 * 1024;

@Injectable()
export class SubmissionsService {
  private readonly logger = new Logger(SubmissionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
    private readonly judge: JudgeService,
    private readonly feedback: FeedbackService,
    private readonly telemetry: TelemetryService,
    private readonly experiment: ExperimentService,
  ) {}

  /**
   * Boton "Ejecutar": prueba solo contra los casos visibles y no cuenta como
   * envio. Se comporta igual en las dos condiciones, porque los casos visibles
   * ya estan en el enunciado; por eso mostrar su detalle aqui no filtra
   * informacion propia de la condicion PROG.
   */
  async run(sessionId: string, attemptId: string, code: string) {
    const attempt = await this.experiment.requireOpenAttempt(sessionId, attemptId);
    assertCodeSize(code);

    const exercise = this.catalog.get(attempt.exerciseSlug);
    const result = await this.judge.judgeVisibleRun(exercise, code);

    await this.prisma.attempt.update({ where: { id: attemptId }, data: { lastCode: code } });
    await this.telemetry.record(sessionId, 'run_clicked', attemptId, {
      visibleTestsPassed: result.testsPassed,
      visibleTestsTotal: result.testsTotal,
      judgeMs: result.judgeMs,
    });
    await this.telemetry.record(sessionId, 'code_snapshot', attemptId, {
      trigger: 'run',
      codeLength: code.length,
      codeHash: hashCode(code),
    });

    return {
      judgeMs: result.judgeMs,
      testsPassed: result.testsPassed,
      testsTotal: result.testsTotal,
      results: result.outcomes.map((o) => ({
        id: o.test.id,
        status: o.status,
        input: o.test.input,
        expected: o.test.expected,
        got: o.got,
        stderr: o.stderrExcerpt,
        durationMs: o.durationMs,
      })),
    };
  }

  /** Boton "Enviar": veredicto oficial contra todos los casos. */
  async submit(sessionId: string, attemptId: string, code: string) {
    const attempt = await this.experiment.requireOpenAttempt(sessionId, attemptId);
    assertCodeSize(code);

    const exercise = this.catalog.get(attempt.exerciseSlug);
    const mode = attempt.block.feedbackMode as FeedbackMode;

    const previous = await this.prisma.submission.findMany({
      where: { attemptId },
      select: { verdict: true },
    });
    if (previous.some((s) => s.verdict === 'ACCEPTED')) {
      throw new BadRequestException('Este ejercicio ya fue resuelto');
    }

    const result = await this.judge.judgeSubmission(exercise, code);
    const attemptNo = previous.length + 1;
    const failedAttempts =
      previous.length + (result.verdict === 'ACCEPTED' ? 0 : 1);

    const payload = this.feedback.build({ mode, exercise, result, failedAttempts });

    await this.prisma.submission.create({
      data: {
        attemptId,
        attemptNo,
        code,
        verdict: result.verdict,
        testsPassed: result.testsPassed,
        testsTotal: result.testsTotal,
        runtimeMs: result.runtimeMs,
        judgeMs: result.judgeMs,
        errorClass: result.errorClass,
        hintLevel: payload.hintLevel,
      },
    });

    await this.telemetry.record(sessionId, 'submission', attemptId, {
      attemptNo,
      verdict: result.verdict,
      testsPassed: result.testsPassed,
      testsTotal: result.testsTotal,
      errorClass: result.errorClass,
      judgeMs: result.judgeMs,
      runtimeMs: result.runtimeMs,
      aborted: result.aborted,
    });
    await this.telemetry.record(sessionId, 'code_snapshot', attemptId, {
      trigger: 'submit',
      attemptNo,
      codeLength: code.length,
      codeHash: hashCode(code),
    });

    if (payload.hintLevel > attempt.maxHintLevel) {
      await this.prisma.attempt.update({
        where: { id: attemptId },
        data: { maxHintLevel: payload.hintLevel },
      });
      await this.telemetry.record(sessionId, 'hint_shown', attemptId, {
        hintLevel: payload.hintLevel,
        attemptNo,
      });
    }

    await this.prisma.attempt.update({ where: { id: attemptId }, data: { lastCode: code } });

    if (result.verdict === 'ACCEPTED') {
      await this.experiment.closeAttempt(sessionId, attemptId, 'SOLVED');
    }

    return { attemptNo, feedback: payload, solved: result.verdict === 'ACCEPTED' };
  }
}

function hashCode(code: string) {
  return createHash('sha256').update(code).digest('hex').slice(0, 16);
}

function assertCodeSize(code: string) {
  if (typeof code !== 'string' || code.trim().length === 0) {
    throw new BadRequestException('El codigo no puede estar vacio');
  }
  if (Buffer.byteLength(code, 'utf8') > MAX_CODE_BYTES) {
    throw new BadRequestException('El codigo excede el tamano maximo permitido');
  }
}
