import { Global, Module } from '@nestjs/common';
import { JudgeService } from './judge.service';
import { FeedbackService } from './feedback.service';

@Global()
@Module({
  providers: [JudgeService, FeedbackService],
  exports: [JudgeService, FeedbackService],
})
export class JudgeModule {}
