export const API_URL = process.env.NEXT_PUBLIC_API_URL || '/backend';

const TOKEN_KEY = 'codearena.token';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.sessionStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  window.sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  window.sessionStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit & { auth?: boolean }): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (init?.auth !== false) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string>) },
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(body?.message ?? `Error ${response.status}`, response.status);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

// --- Contratos que devuelve el orquestador del backend -----------------------

export interface VisibleTest {
  id: string;
  input: string;
  expected: string;
}

export interface ExerciseView {
  slug: string;
  title: string;
  level: string;
  statement: string;
  inputFormat: string;
  outputFormat: string;
  starterCode: string;
  timeLimitSec: number;
  visibleTests: VisibleTest[];
  totalTests: number;
}

export interface AttemptView {
  id: string;
  blockIndex: number;
  orderIndex: number;
  exerciseCount: number;
  isWarmup: boolean;
  remainingMs: number;
  lastCode: string | null;
  maxHintLevel: number;
  exercise: ExerciseView;
}

export interface Hint {
  level: number;
  kind: 'FAILING_TEST' | 'CONCEPTUAL' | 'STRATEGIC';
  text: string;
}

export interface Feedback {
  mode: 'BIN' | 'PROG';
  verdict: string;
  testsPassed: number;
  testsTotal: number;
  hintLevel: number;
  errorClass?: string;
  errorMessage?: string;
  failingTest?: {
    label: string;
    input: string;
    expected: string;
    got: string;
    truncated: boolean;
  };
  hints?: Hint[];
}

export type ProtocolState =
  | { step: 'CONSENT'; participantCode: string }
  | { step: 'BACKGROUND' }
  | {
      step: 'BLOCK_INTRO';
      block: { id: string; index: number; isWarmup: boolean; exerciseCount: number };
    }
  | { step: 'EXERCISE'; attempt: AttemptView }
  | {
      step: 'PAAS';
      attempt: { id: string; exerciseTitle: string; outcome: string | null };
    }
  | { step: 'NASA_TLX'; block: { id: string; index: number } }
  | { step: 'PAUSE' }
  | { step: 'SUS' }
  | { step: 'DONE' };

export interface RunResult {
  judgeMs: number;
  testsPassed: number;
  testsTotal: number;
  results: {
    id: string;
    status: string;
    input: string;
    expected: string;
    got: string;
    stderr: string;
    durationMs: number;
  }[];
}

export const fetchState = () => api<ProtocolState>('/experiment/state');
export const fetchDefinitions = () =>
  api<{
    background: any[];
    paas: any;
    nasaTlx: any[];
    sus: any[];
  }>('/questionnaires/definitions', { auth: false });
