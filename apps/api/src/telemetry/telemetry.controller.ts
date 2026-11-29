import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { CurrentSession, SessionContext, SessionGuard } from '../auth/session.guard';
import { IncomingEvent, TelemetryService } from './telemetry.service';

@Controller('telemetry')
@UseGuards(SessionGuard)
export class TelemetryController {
  constructor(private readonly telemetry: TelemetryService) {}

  @Post('batch')
  async batch(
    @CurrentSession() session: SessionContext,
    @Body() body: { events: IncomingEvent[] },
  ) {
    return this.telemetry.ingestBatch(session.sessionId, body?.events ?? []);
  }
}
