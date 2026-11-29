import { TELEMETRY_TYPES, TelemetryType } from './enums';

/**
 * Contrato tipado de TelemetryEvent.
 *
 * Prisma guarda `payload` como String (SQLite no tiene Json nativo). Esta union
 * es la fuente de verdad: ingest y record validan contra ella y nunca persisten
 * el codigo fuente (ya vive en Submission.code / Attempt.lastCode).
 */

export function isTelemetryType(value: string): value is TelemetryType {
  return (TELEMETRY_TYPES as readonly string[]).includes(value);
}

export type TelemetryPayloadByType = {
  session_start: { participantCode: string; sequence: string };
  block_start: { blockIndex: number; feedbackMode: string; exerciseSet: string };
  problem_opened: Record<string, never>;
  keystroke_batch: { windowMs: number; charsAdded: number; charsDeleted: number };
  code_snapshot: {
    trigger: string;
    codeLength: number;
    codeHash?: string;
    attemptNo?: number;
  };
  run_clicked: { visibleTestsPassed: number; visibleTestsTotal: number; judgeMs: number };
  submission: {
    attemptNo: number;
    verdict: string;
    testsPassed: number;
    testsTotal: number;
    errorClass?: string | null;
    judgeMs: number;
    runtimeMs?: number | null;
    aborted?: boolean;
  };
  hint_shown: { hintLevel: number; attemptNo: number };
  idle_gap: { durationMs: number };
  focus_lost: { durationMs: number };
  problem_ended: { outcome?: string; reason?: string };
  pause_ack: Record<string, never>;
  questionnaire_submitted: { kind: string; score?: number | null };
  session_end: Record<string, never>;
};

export type TelemetryPayload<T extends TelemetryType = TelemetryType> =
  TelemetryPayloadByType[T];

const ALLOWED_KEYS: { [K in TelemetryType]: readonly (keyof TelemetryPayloadByType[K])[] } = {
  session_start: ['participantCode', 'sequence'],
  block_start: ['blockIndex', 'feedbackMode', 'exerciseSet'],
  problem_opened: [],
  keystroke_batch: ['windowMs', 'charsAdded', 'charsDeleted'],
  code_snapshot: ['trigger', 'codeLength', 'codeHash', 'attemptNo'],
  run_clicked: ['visibleTestsPassed', 'visibleTestsTotal', 'judgeMs'],
  submission: [
    'attemptNo',
    'verdict',
    'testsPassed',
    'testsTotal',
    'errorClass',
    'judgeMs',
    'runtimeMs',
    'aborted',
  ],
  hint_shown: ['hintLevel', 'attemptNo'],
  idle_gap: ['durationMs'],
  focus_lost: ['durationMs'],
  problem_ended: ['outcome', 'reason'],
  pause_ack: [],
  questionnaire_submitted: ['kind', 'score'],
  session_end: [],
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Recorta el payload al contrato del tipo y elimina `code` si alguien lo manda.
 * Devuelve null si el tipo no existe o el cuerpo no es un objeto.
 */
export function sanitizeTelemetryPayload(
  type: string,
  raw: unknown,
): Record<string, unknown> | null {
  if (!isTelemetryType(type) || !isPlainObject(raw)) return null;

  const allowed = ALLOWED_KEYS[type];
  const clean: Record<string, unknown> = {};
  for (const key of allowed) {
    const value = raw[key as string];
    if (value !== undefined) clean[key as string] = value;
  }
  return clean;
}

export function parseTelemetryPayload(
  type: string,
  json: string,
): Record<string, unknown> {
  try {
    const parsed = JSON.parse(json);
    return sanitizeTelemetryPayload(type, parsed) ?? {};
  } catch {
    return {};
  }
}
