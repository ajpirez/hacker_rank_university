import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { CatalogModule } from './catalog/catalog.module';
import { RunnerModule } from './runner/runner.module';
import { JudgeModule } from './judge/judge.module';
import { TelemetryModule } from './telemetry/telemetry.module';
import { ExperimentModule } from './experiment/experiment.module';
import { SubmissionsModule } from './submissions/submissions.module';
import { QuestionnairesModule } from './questionnaires/questionnaires.module';
import { AdminModule } from './admin/admin.module';
import { SessionGuard } from './auth/session.guard';
import { AdminGuard } from './auth/admin.guard';
import { HealthController } from './health.controller';

@Module({
  imports: [
    PrismaModule,
    CatalogModule,
    RunnerModule,
    JudgeModule,
    TelemetryModule,
    ExperimentModule,
    SubmissionsModule,
    QuestionnairesModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [SessionGuard, AdminGuard],
})
export class AppModule {}
