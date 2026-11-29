import { Injectable } from '@nestjs/common';
import { FeedbackMode } from '../common/enums';
import { Exercise, Verdict } from '../catalog/exercise.types';
import { JudgeResult, TestOutcome } from './judge.service';

export interface RevealedTest {
  label: string;
  input: string;
  expected: string;
  got: string;
  /** true si la entrada era demasiado grande para mostrarla completa. */
  truncated: boolean;
}

export interface Hint {
  level: number;
  kind: 'FAILING_TEST' | 'CONCEPTUAL' | 'STRATEGIC';
  text: string;
}

export interface FeedbackPayload {
  mode: FeedbackMode;
  verdict: Verdict;
  testsPassed: number;
  testsTotal: number;
  /** Solo en PROG. Nivel maximo de pista concedido en este envio (0-3). */
  hintLevel: number;
  errorClass?: string;
  errorMessage?: string;
  failingTest?: RevealedTest;
  hints?: Hint[];
}

/** Sobre este largo, la entrada del caso que falla no se muestra completa. */
const MAX_REVEALED_INPUT = 400;

/**
 * Construye lo que el participante ve despues de un envio.
 *
 * Este servicio es el UNICO lugar donde se manipula la variable independiente.
 * La ejecucion del codigo, los casos de prueba y el veredicto son identicos en
 * ambas condiciones: lo unico que cambia es cuanto de ese resultado se revela.
 * Concentrarlo en un solo punto es lo que permite afirmar que las condiciones no
 * difieren en nada distinto de lo intencionado, y es tambien lo que garantiza
 * que la dificultad efectiva del ejercicio sea la misma en las dos.
 */
@Injectable()
export class FeedbackService {
  build(args: {
    mode: FeedbackMode;
    exercise: Exercise;
    result: JudgeResult;
    /** Envios fallidos acumulados en este ejercicio, incluido el actual. */
    failedAttempts: number;
  }): FeedbackPayload {
    const { mode, exercise, result, failedAttempts } = args;

    const base = {
      mode,
      verdict: result.verdict,
      testsPassed: result.testsPassed,
      testsTotal: result.testsTotal,
    };

    // Condicion de control: veredicto global y conteo agregado, nada mas.
    // Es el modelo de retroalimentacion de una plataforma tipo HackerRank.
    if (mode === 'BIN') {
      return { ...base, hintLevel: 0 };
    }

    // Un envio aceptado no necesita ayuda: la escalera solo avanza con fallos.
    if (result.verdict === 'ACCEPTED') {
      return { ...base, hintLevel: 0, hints: [] };
    }

    const hintLevel = Math.min(failedAttempts, 3);
    const hints: Hint[] = [];
    const failure = firstFailure(result.outcomes);

    // Nivel 1: categoria del fallo y el caso minimo que falla.
    if (hintLevel >= 1 && failure) {
      hints.push({
        level: 1,
        kind: 'FAILING_TEST',
        text: describeFailure(result.errorClass, failure),
      });
    }
    // Nivel 2: pista conceptual. Nombra el borde no cubierto, sin la correccion.
    if (hintLevel >= 2) {
      hints.push({ level: 2, kind: 'CONCEPTUAL', text: exercise.hints.conceptual });
    }
    // Nivel 3: pista estrategica. Sugiere estructura o recorrido, sin codigo.
    if (hintLevel >= 3) {
      hints.push({ level: 3, kind: 'STRATEGIC', text: exercise.hints.strategic });
    }

    return {
      ...base,
      hintLevel,
      hints,
      errorClass: result.errorClass ?? undefined,
      errorMessage: failure?.stderrExcerpt || undefined,
      failingTest: hintLevel >= 1 ? revealTest(result.errorClass, failure) : undefined,
    };
  }
}

function firstFailure(outcomes: TestOutcome[]): TestOutcome | undefined {
  return outcomes.find((o) => o.status !== 'PASSED' && o.status !== 'NOT_RUN');
}

function describeFailure(errorClass: string | null, failure: TestOutcome): string {
  switch (errorClass) {
    case 'COMPILE_ERROR':
      return 'Tu codigo no llego a ejecutarse: tiene un error de sintaxis o de indentacion.';
    case 'RUNTIME_ERROR':
      return 'Tu codigo se interrumpio con una excepcion durante la ejecucion.';
    case 'TIME_LIMIT_EXCEEDED':
      return (
        'Tu codigo excedio el limite de tiempo en una de las entradas grandes. ' +
        'Con las entradas chicas responde bien, asi que el problema no es la logica ' +
        'sino cuanto trabajo hace por cada dato.'
      );
    default:
      return `Tu codigo entrego una respuesta distinta a la esperada en el caso mas pequeno que falla${
        failure.test.label ? ` (${failure.test.label})` : ''
      }.`;
  }
}

function revealTest(errorClass: string | null, failure?: TestOutcome): RevealedTest | undefined {
  if (!failure) return undefined;

  // En un exceso de tiempo el contenido de la entrada no aporta nada: el
  // participante necesita saber que es un problema de tamano, no de datos.
  if (errorClass === 'TIME_LIMIT_EXCEEDED') {
    return {
      label: failure.test.label ?? 'entrada grande',
      input: `[entrada de ${failure.test.input.length} caracteres, omitida]`,
      expected: failure.test.expected,
      got: '[sin salida: se agoto el tiempo]',
      truncated: true,
    };
  }

  const truncated = failure.test.input.length > MAX_REVEALED_INPUT;
  return {
    label: failure.test.label ?? 'caso oculto',
    input: truncated
      ? `${failure.test.input.slice(0, MAX_REVEALED_INPUT)}\n[... entrada truncada]`
      : failure.test.input,
    expected: failure.test.expected,
    got: failure.got || '[sin salida]',
    truncated,
  };
}
