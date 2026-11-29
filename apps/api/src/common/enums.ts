/**
 * Valores validos de los campos String del esquema. SQLite no soporta enums en
 * Prisma, asi que la fuente de verdad vive aqui.
 */

export const SEQUENCES = ['SEC_A', 'SEC_B'] as const;
export type Sequence = (typeof SEQUENCES)[number];

export const FEEDBACK_MODES = ['BIN', 'PROG'] as const;
export type FeedbackMode = (typeof FEEDBACK_MODES)[number];

export const OUTCOMES = ['SOLVED', 'TIMEOUT', 'SKIPPED'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const SEEN_BEFORE = ['YES', 'NO', 'UNSURE'] as const;
export type SeenBefore = (typeof SEEN_BEFORE)[number];

export const QUESTIONNAIRE_KINDS = [
  'BACKGROUND',
  'PAAS',
  'NASA_TLX',
  'SUS',
  'INTERVIEW',
] as const;
export type QuestionnaireKind = (typeof QUESTIONNAIRE_KINDS)[number];

/**
 * Configuracion de bloques por secuencia (contrabalanceo de orden).
 *
 * El bloque 0 es el calentamiento y no entra en el analisis. Los bloques 1 y 2
 * son las dos condiciones. Cada conjunto de ejercicios aparece el mismo numero
 * de veces en cada condicion al alternar SEC_A y SEC_B entre participantes.
 */
export const BLOCK_PLAN: Record<
  Sequence,
  { index: number; feedbackMode: FeedbackMode; exerciseSet: string }[]
> = {
  SEC_A: [
    { index: 0, feedbackMode: 'BIN', exerciseSet: 'WARMUP' },
    { index: 1, feedbackMode: 'BIN', exerciseSet: 'SET_1' },
    { index: 2, feedbackMode: 'PROG', exerciseSet: 'SET_2' },
  ],
  SEC_B: [
    { index: 0, feedbackMode: 'BIN', exerciseSet: 'WARMUP' },
    { index: 1, feedbackMode: 'PROG', exerciseSet: 'SET_1' },
    { index: 2, feedbackMode: 'BIN', exerciseSet: 'SET_2' },
  ],
};

/** Orden ascendente de dificultad dentro de cada bloque (facil, medio). */
export const LEVEL_ORDER = ['N1', 'N2'] as const;

export const TELEMETRY_TYPES = [
  'session_start',
  'block_start',
  'problem_opened',
  'keystroke_batch',
  'code_snapshot',
  'run_clicked',
  'submission',
  'hint_shown',
  'idle_gap',
  'focus_lost',
  'problem_ended',
  'pause_ack',
  'questionnaire_submitted',
  'session_end',
] as const;
export type TelemetryType = (typeof TELEMETRY_TYPES)[number];
