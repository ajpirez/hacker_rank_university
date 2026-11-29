import { spawn } from 'node:child_process';
import { MAX_OUTPUT_BYTES, RunResult } from './runner.interface';

/**
 * Ejecuta un proceso con entrada por stdin, tope de salida y limite de tiempo de
 * pared. Devuelve siempre un RunResult: los fallos se reportan como datos, no
 * como excepciones, porque un programa del participante que revienta es un
 * resultado esperado del experimento y no un error del servidor.
 */
export function spawnWithLimits(
  command: string,
  args: string[],
  stdin: string,
  timeLimitMs: number,
): Promise<RunResult> {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const child = spawn(command, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    const finish = (exitCode: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        stdout,
        stderr,
        exitCode,
        timedOut,
        durationMs: Date.now() - startedAt,
      });
    };

    const timer = setTimeout(() => {
      timedOut = true;
      // SIGKILL directo: el proceso puede estar en un bucle que no atiende senales.
      child.kill('SIGKILL');
      // Red de seguridad si el proceso no muere (ocurre con algunos wrappers en Windows).
      setTimeout(() => finish(null), 1500);
    }, timeLimitMs);

    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < MAX_OUTPUT_BYTES) stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < MAX_OUTPUT_BYTES) stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      stderr += `\n[runner] no se pudo lanzar el proceso: ${err.message}`;
      finish(null);
    });
    child.on('close', (code) => finish(code));

    child.stdin.on('error', () => {
      // El proceso puede cerrar stdin antes de que terminemos de escribir
      // (por ejemplo si falla al importar un modulo). No es un error del servidor.
    });
    child.stdin.write(stdin);
    child.stdin.end();
  });
}
