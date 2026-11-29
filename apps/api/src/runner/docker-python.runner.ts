import { Injectable, Logger } from '@nestjs/common';
import { CodeRunner, RunRequest, RunResult } from './runner.interface';
import { spawnWithLimits } from './spawn-util';

/**
 * Ejecuta cada envio en un contenedor descartable, sin red y con limites de CPU,
 * memoria y numero de procesos. Es el modo declarado en la propuesta.
 *
 * El codigo se inyecta codificado en base64 dentro del comando en vez de montar
 * un volumen: montar directorios de Windows en Docker Desktop es fragil y, sobre
 * todo, stdin queda libre para la entrada del caso de prueba (que es justo lo que
 * el programa del participante tiene que leer).
 */
@Injectable()
export class DockerPythonRunner extends CodeRunner {
  readonly name = 'docker';
  private readonly logger = new Logger(DockerPythonRunner.name);
  private readonly image = process.env.DOCKER_IMAGE || 'python:3.12-alpine';
  private readonly memory = process.env.DOCKER_MEMORY || '256m';
  private readonly cpus = process.env.DOCKER_CPUS || '0.5';

  constructor() {
    super();
    this.logger.log(`Ejecutando en contenedores descartables (imagen ${this.image})`);
  }

  async run({ code, stdin, timeLimitMs }: RunRequest): Promise<RunResult> {
    const encoded = Buffer.from(code, 'utf8').toString('base64');
    // `exec` reemplaza el shell por el interprete, para que el limite de tiempo
    // del contenedor aplique al proceso de Python y no a un shell intermedio.
    const script =
      `printf '%s' '${encoded}' | base64 -d > /tmp/main.py && exec python3 -I -B /tmp/main.py`;

    const args = [
      'run',
      '--rm',
      '-i',
      '--network=none',
      `--memory=${this.memory}`,
      `--memory-swap=${this.memory}`,
      `--cpus=${this.cpus}`,
      '--pids-limit=64',
      '--read-only',
      '--tmpfs=/tmp:rw,size=16m,exec',
      '--security-opt=no-new-privileges',
      '--user=65534:65534',
      this.image,
      'sh',
      '-c',
      script,
    ];

    // Se concede un margen al limite del host: arrancar el contenedor cuesta
    // cientos de milisegundos y ese costo no debe contar como exceso de tiempo
    // del participante. El descuento real se hace despues con judgeMs.
    const result = await spawnWithLimits('docker', args, stdin, timeLimitMs + 5000);

    if (result.exitCode === 137 || /Killed|OOM/i.test(result.stderr)) {
      return { ...result, stderr: `${result.stderr}\n[runner] limite de memoria excedido` };
    }
    return result;
  }
}
