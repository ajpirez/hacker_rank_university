import { Injectable, Logger } from '@nestjs/common';
import { CatalogService } from '../catalog/catalog.service';
import { Exercise, TestCase, Verdict } from '../catalog/exercise.types';
import { CodeRunner } from '../runner/runner.interface';

export type TestStatus =
  | 'PASSED'
  | 'WRONG_OUTPUT'
  | 'RUNTIME_ERROR'
  | 'TIME_LIMIT_EXCEEDED'
  | 'NOT_RUN';

export interface TestOutcome {
  test: TestCase;
  status: TestStatus;
  got: string;
  stderrExcerpt: string;
  durationMs: number;
}

export interface JudgeResult {
  verdict: Verdict;
  testsPassed: number;
  testsTotal: number;
  /** Duracion del caso mas lento que llego a ejecutarse. */
  runtimeMs: number;
  /** Tiempo de pared total del juez. Se descuenta del tiempo de resolucion. */
  judgeMs: number;
  errorClass: string | null;
  outcomes: TestOutcome[];
  /** true si se agoto el presupuesto global y quedaron casos sin ejecutar. */
  aborted: boolean;
}

/**
 * Presupuesto global de un envio. Una solucion correcta termina en menos de dos
 * segundos; este tope solo afecta a soluciones rotas o cuadraticas, y evita que
 * el participante espere medio minuto por un veredicto que ya se sabe negativo.
 */
const TOTAL_BUDGET_MS = 20_000;

@Injectable()
export class JudgeService {
  private readonly logger = new Logger(JudgeService.name);

  constructor(
    private readonly runner: CodeRunner,
    private readonly catalog: CatalogService,
  ) {}

  /** Evalua contra todos los casos: es el veredicto oficial de un envio. */
  async judgeSubmission(exercise: Exercise, code: string): Promise<JudgeResult> {
    return this.execute(exercise, code, this.orderedTests(exercise.slug));
  }

  /** Evalua solo contra los casos visibles: es el boton "Ejecutar", no cuenta como envio. */
  async judgeVisibleRun(exercise: Exercise, code: string): Promise<JudgeResult> {
    return this.execute(exercise, code, this.catalog.visibleTests(exercise.slug));
  }

  /**
   * Casos ordenados por tamano de entrada creciente. Importa para dos cosas:
   * el caso minimo que falla (que es lo que revela la condicion PROG) queda
   * naturalmente primero, y las entradas grandes se ejecutan al final, cuando
   * ya se sabe si vale la pena gastar el presupuesto en ellas.
   */
  private orderedTests(slug: string): TestCase[] {
    return [...this.catalog.tests(slug)].sort((a, b) => {
      if (a.visible !== b.visible) return a.visible ? -1 : 1;
      return a.input.length - b.input.length;
    });
  }

  private async execute(
    exercise: Exercise,
    code: string,
    tests: TestCase[],
  ): Promise<JudgeResult> {
    const startedAt = Date.now();
    const outcomes: TestOutcome[] = [];
    let runtimeMs = 0;
    let aborted = false;

    for (const test of tests) {
      if (Date.now() - startedAt > TOTAL_BUDGET_MS) {
        aborted = true;
        outcomes.push({
          test,
          status: 'NOT_RUN',
          got: '',
          stderrExcerpt: '',
          durationMs: 0,
        });
        continue;
      }

      let result;
      try {
        result = await this.runner.run({
          code,
          stdin: test.input,
          timeLimitMs: exercise.executionTimeLimitMs,
        });
      } catch (err) {
        this.logger.error(`Fallo del runner en ${exercise.slug}/${test.id}: ${err}`);
        return {
          verdict: 'INTERNAL_ERROR',
          testsPassed: outcomes.filter((o) => o.status === 'PASSED').length,
          testsTotal: tests.length,
          runtimeMs,
          judgeMs: Date.now() - startedAt,
          errorClass: 'INTERNAL_ERROR',
          outcomes,
          aborted: true,
        };
      }

      runtimeMs = Math.max(runtimeMs, result.durationMs);
      const got = normalize(result.stdout);

      let status: TestStatus;
      if (result.timedOut) status = 'TIME_LIMIT_EXCEEDED';
      else if (result.exitCode !== 0) status = 'RUNTIME_ERROR';
      else if (got === normalize(test.expected)) status = 'PASSED';
      else status = 'WRONG_OUTPUT';

      outcomes.push({
        test,
        status,
        got,
        stderrExcerpt: excerptStderr(result.stderr),
        durationMs: result.durationMs,
      });
    }

    const testsPassed = outcomes.filter((o) => o.status === 'PASSED').length;
    const errorClass = firstFailureClass(outcomes);

    return {
      verdict: verdictFrom(errorClass, testsPassed, tests.length),
      testsPassed,
      testsTotal: tests.length,
      runtimeMs,
      judgeMs: Date.now() - startedAt,
      errorClass,
      outcomes,
      aborted,
    };
  }
}

/**
 * Normaliza la salida antes de comparar: se ignoran los espacios al final de
 * cada linea y las lineas vacias del final. Un `print` que deja un salto de
 * linea extra no debe contar como respuesta incorrecta, porque seria ruido sin
 * relacion con la variable manipulada.
 */
function normalize(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n+$/, '');
}

function excerptStderr(stderr: string): string {
  const lines = stderr
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  // La ultima linea de un traceback de Python es la que nombra la excepcion.
  return lines.slice(-3).join('\n').slice(0, 500);
}

/**
 * Clase del primer fallo en orden de ejecucion. Como los casos van de menor a
 * mayor tamano, "el primero" coincide con el caso minimo que falla.
 */
function firstFailureClass(outcomes: TestOutcome[]): string | null {
  const failure = outcomes.find((o) => o.status !== 'PASSED' && o.status !== 'NOT_RUN');
  if (!failure) {
    return outcomes.some((o) => o.status === 'NOT_RUN') ? 'TIME_LIMIT_EXCEEDED' : null;
  }
  if (failure.status === 'RUNTIME_ERROR') {
    return /SyntaxError|IndentationError|TabError/.test(failure.stderrExcerpt)
      ? 'COMPILE_ERROR'
      : 'RUNTIME_ERROR';
  }
  if (failure.status === 'TIME_LIMIT_EXCEEDED') return 'TIME_LIMIT_EXCEEDED';
  return 'WRONG_OUTPUT';
}

function verdictFrom(errorClass: string | null, passed: number, total: number): Verdict {
  if (errorClass === null && passed === total) return 'ACCEPTED';
  switch (errorClass) {
    case 'COMPILE_ERROR':
    case 'RUNTIME_ERROR':
      return 'RUNTIME_ERROR';
    case 'TIME_LIMIT_EXCEEDED':
      return 'TIME_LIMIT_EXCEEDED';
    default:
      return 'WRONG_ANSWER';
  }
}
