export type Level = 'WARMUP' | 'N1' | 'N2';
export type ExerciseSetName = 'WARMUP' | 'SET_1' | 'SET_2';

export type Verdict =
  | 'ACCEPTED'
  | 'WRONG_ANSWER'
  | 'RUNTIME_ERROR'
  | 'TIME_LIMIT_EXCEEDED'
  | 'INTERNAL_ERROR';

export interface TestCase {
  /** Identificador estable, se usa para reportar el caso minimo que falla. */
  id: string;
  input: string;
  expected: string;
  /** Los casos visibles se muestran en el enunciado y en el boton "Ejecutar". */
  visible: boolean;
  /** Descripcion corta del borde que cubre el caso. Solo para documentacion interna. */
  label?: string;
}

export interface BuggySolution {
  label: string;
  code: string;
  /** Veredicto que el juez DEBE emitir. Lo comprueba scripts/verify-catalog.ts. */
  expectVerdict: Verdict;
}

export interface Exercise {
  slug: string;
  set: ExerciseSetName;
  level: Level;
  /**
   * Familia conceptual. Los ejercicios de SET_1 y SET_2 con el mismo pairKey son
   * el par equivalente exigido por el contrabalanceo: mismo nivel, misma familia,
   * longitud de solucion de referencia comparable, enunciado y datos distintos.
   */
  conceptFamily: string;
  pairKey: string;
  title: string;
  /** Limite de tiempo de la tarea para el participante, en segundos. */
  timeLimitSec: number;
  /** Limite de tiempo de ejecucion por caso de prueba, en milisegundos. */
  executionTimeLimitMs: number;
  statement: string;
  inputFormat: string;
  outputFormat: string;
  starterCode: string;
  referenceSolution: string;
  buggySolutions: BuggySolution[];
  hints: {
    /** Pista de nivel 2: nombra la propiedad o caso de borde no cubierto. */
    conceptual: string;
    /** Pista de nivel 3: sugiere estrategia o estructura, sin escribir codigo. */
    strategic: string;
  };
  tests: TestCase[];
  /**
   * Casos generados de forma determinista (tipicamente los de rendimiento, que
   * son demasiado grandes para escribirlos a mano). Se materializan una sola vez
   * al arrancar y quedan memorizados en CatalogService.
   */
  dynamicTests?: () => TestCase[];
}
