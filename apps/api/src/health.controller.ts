import { Controller, Get } from '@nestjs/common';
import { CodeRunner } from './runner/runner.interface';
import { CatalogService } from './catalog/catalog.service';

@Controller('health')
export class HealthController {
  constructor(
    private readonly runner: CodeRunner,
    private readonly catalog: CatalogService,
  ) {}

  /**
   * Comprobacion previa a cada sesion: confirma que el ejecutor de codigo
   * responde. El paso 0.2 del protocolo exige verificarlo antes de que llegue
   * el participante, porque un juez caido invalida la sesion completa.
   */
  @Get()
  async check() {
    const started = Date.now();
    const result = await this.runner.run({
      code: 'print(21 * 2)',
      stdin: '',
      timeLimitMs: 10_000,
    });

    return {
      status: result.stdout.trim() === '42' ? 'ok' : 'runner_failed',
      runner: this.runner.name,
      runnerLatencyMs: Date.now() - started,
      exercises: this.catalog.all().length,
      runnerStderr: result.stderr.slice(0, 300) || null,
    };
  }
}
