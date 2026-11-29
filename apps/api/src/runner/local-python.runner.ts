import { Injectable, Logger } from '@nestjs/common';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CodeRunner, RunRequest, RunResult } from './runner.interface';
import { spawnWithLimits } from './spawn-util';

/**
 * Ejecuta el codigo con un subproceso de Python en la propia maquina.
 *
 * ADVERTENCIA: no hay aislamiento real. El codigo del participante corre con los
 * permisos del proceso del servidor y puede leer el disco o abrir la red.
 * Es aceptable en el escenario del estudio (sesiones presenciales individuales y
 * supervisadas, en un equipo dedicado del investigador) y es lo que permite
 * levantar el sistema sin dependencias. Para cualquier despliegue expuesto,
 * usar RUNNER=docker.
 */
@Injectable()
export class LocalPythonRunner extends CodeRunner {
  readonly name = 'local';
  private readonly logger = new Logger(LocalPythonRunner.name);
  private readonly pythonBin = process.env.PYTHON_BIN || 'python';

  constructor() {
    super();
    this.logger.warn(
      `Ejecutando con subprocesos locales de Python ("${this.pythonBin}"). ` +
        'Sin aislamiento: usar solo en desarrollo o en sesiones supervisadas.',
    );
  }

  async run({ code, stdin, timeLimitMs }: RunRequest): Promise<RunResult> {
    const dir = await mkdtemp(join(tmpdir(), 'codearena-'));
    const file = join(dir, 'main.py');
    try {
      await writeFile(file, code, 'utf8');
      // -I: modo aislado (ignora PYTHONPATH y el directorio del usuario).
      // -B: no escribe .pyc, para no dejar basura entre envios.
      return await spawnWithLimits(this.pythonBin, ['-I', '-B', file], stdin, timeLimitMs);
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}
