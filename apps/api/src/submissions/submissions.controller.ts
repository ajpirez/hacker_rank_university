import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentSession, SessionContext, SessionGuard } from '../auth/session.guard';
import { SubmissionsService } from './submissions.service';

@Controller('attempts/:attemptId')
@UseGuards(SessionGuard)
export class SubmissionsController {
  constructor(private readonly submissions: SubmissionsService) {}

  @Post('run')
  run(
    @CurrentSession() session: SessionContext,
    @Param('attemptId') attemptId: string,
    @Body() body: { code: string },
  ) {
    return this.submissions.run(session.sessionId, attemptId, body?.code);
  }

  @Post('submit')
  submit(
    @CurrentSession() session: SessionContext,
    @Param('attemptId') attemptId: string,
    @Body() body: { code: string },
  ) {
    return this.submissions.submit(session.sessionId, attemptId, body?.code);
  }
}
