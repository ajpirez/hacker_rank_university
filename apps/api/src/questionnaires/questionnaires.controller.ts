import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { CurrentSession, SessionContext, SessionGuard } from '../auth/session.guard';
import { QuestionnairesService } from './questionnaires.service';

@Controller('questionnaires')
export class QuestionnairesController {
  constructor(private readonly questionnaires: QuestionnairesService) {}

  /** Publico: son solo las definiciones de los instrumentos, sin datos. */
  @Get('definitions')
  definitions() {
    return this.questionnaires.definitions();
  }

  @Post('background')
  @UseGuards(SessionGuard)
  background(
    @CurrentSession() session: SessionContext,
    @Body() body: { answers: Record<string, unknown> },
  ) {
    return this.questionnaires.saveBackground(session.sessionId, body.answers);
  }

  @Post('nasa-tlx')
  @UseGuards(SessionGuard)
  nasaTlx(
    @CurrentSession() session: SessionContext,
    @Body() body: { blockId: string; answers: Record<string, number> },
  ) {
    return this.questionnaires.saveNasaTlx(session.sessionId, body.blockId, body.answers);
  }

  @Post('sus')
  @UseGuards(SessionGuard)
  sus(
    @CurrentSession() session: SessionContext,
    @Body() body: { answers: Record<string, number> },
  ) {
    return this.questionnaires.saveSus(session.sessionId, body.answers);
  }

  @Post('interview')
  @UseGuards(SessionGuard)
  interview(
    @CurrentSession() session: SessionContext,
    @Body() body: { notes: Record<string, unknown> },
  ) {
    return this.questionnaires.saveInterview(session.sessionId, body.notes);
  }
}
