import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface SessionContext {
  sessionId: string;
  participantId: string;
  participantCode: string;
  sequence: string;
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const header: string | undefined = request.headers['authorization'];
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token) throw new UnauthorizedException('Falta el token de sesion');

    const session = await this.prisma.session.findUnique({
      where: { token },
      include: { participant: true },
    });
    if (!session) throw new UnauthorizedException('Sesion invalida');

    request.sessionContext = {
      sessionId: session.id,
      participantId: session.participantId,
      participantCode: session.participant.code,
      sequence: session.participant.sequence,
    } satisfies SessionContext;
    return true;
  }
}

export const CurrentSession = createParamDecorator(
  (_data: unknown, context: ExecutionContext): SessionContext =>
    context.switchToHttp().getRequest().sessionContext,
);
