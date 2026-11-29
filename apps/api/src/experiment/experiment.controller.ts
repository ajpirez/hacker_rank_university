import { Body, Controller, Get, Param, Post, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentSession, SessionContext, SessionGuard } from '../auth/session.guard';
import { ConsentInput, ExperimentService } from './experiment.service';
import { SeenBefore } from '../common/enums';

@Controller('experiment')
export class ExperimentController {
  constructor(private readonly experiment: ExperimentService) {}

  /** Publico: intercambia un codigo de participante por un token de sesion. */
  @Post('session')
  startSession(@Body() body: { code: string }) {
    return this.experiment.startSession(body?.code ?? '');
  }

  @Get('state')
  @UseGuards(SessionGuard)
  state(@CurrentSession() session: SessionContext) {
    return this.experiment.getState(session.sessionId);
  }

  /** Siempre el mismo archivo. El participante lo lee y lo firma; no lo sube. */
  @Get('consent/document')
  @UseGuards(SessionGuard)
  async consentDocument(@Res() res: Response) {
    const file = await this.experiment.browserConsentFile();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    res.setHeader(
      'Content-Disposition',
      'inline; filename="Consentimiento_Informado_CodeArena.docx"',
    );
    res.send(file);
  }

  @Post('consent')
  @UseGuards(SessionGuard)
  async consent(@CurrentSession() session: SessionContext, @Body() body: ConsentInput) {
    await this.experiment.saveConsent(session.sessionId, body ?? ({} as ConsentInput));
    return this.experiment.getState(session.sessionId);
  }

  @Post('blocks/:blockId/start')
  @UseGuards(SessionGuard)
  async startBlock(
    @CurrentSession() session: SessionContext,
    @Param('blockId') blockId: string,
  ) {
    await this.experiment.startBlock(session.sessionId, blockId);
    return this.experiment.getState(session.sessionId);
  }

  @Post('pause/ack')
  @UseGuards(SessionGuard)
  async ackPause(@CurrentSession() session: SessionContext) {
    await this.experiment.acknowledgePause(session.sessionId);
    return this.experiment.getState(session.sessionId);
  }

  @Post('attempts/:attemptId/paas')
  @UseGuards(SessionGuard)
  async paas(
    @CurrentSession() session: SessionContext,
    @Param('attemptId') attemptId: string,
    @Body() body: { paasScore: number; seenBefore: SeenBefore },
  ) {
    await this.experiment.savePaas(
      session.sessionId,
      attemptId,
      body.paasScore,
      body.seenBefore,
    );
    return this.experiment.getState(session.sessionId);
  }

  /** Autoguardado del editor, para poder reconstruir una sesion interrumpida. */
  @Post('attempts/:attemptId/draft')
  @UseGuards(SessionGuard)
  async draft(
    @CurrentSession() session: SessionContext,
    @Param('attemptId') attemptId: string,
    @Body() body: { code: string },
  ) {
    await this.experiment.saveDraft(session.sessionId, attemptId, body?.code ?? '');
    return { saved: true };
  }
}
