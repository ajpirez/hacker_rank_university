export interface RunRequest {
  code: string;
  stdin: string;
  timeLimitMs: number;
}

export interface RunResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  /** Tiempo de pared de la ejecucion, en milisegundos. */
  durationMs: number;
}

export abstract class CodeRunner {
  abstract readonly name: string;
  abstract run(request: RunRequest): Promise<RunResult>;
}

/** Tope de salida capturada, para que un bucle que imprime no llene la memoria. */
export const MAX_OUTPUT_BYTES = 64 * 1024;
