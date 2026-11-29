import { Global, Module } from '@nestjs/common';
import { CodeRunner } from './runner.interface';
import { LocalPythonRunner } from './local-python.runner';
import { DockerPythonRunner } from './docker-python.runner';

@Global()
@Module({
  providers: [
    {
      provide: CodeRunner,
      useFactory: () =>
        (process.env.RUNNER || 'local') === 'docker'
          ? new DockerPythonRunner()
          : new LocalPythonRunner(),
    },
  ],
  exports: [CodeRunner],
})
export class RunnerModule {}
