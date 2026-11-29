import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';

/**
 * Protege las rutas del moderador (crear participantes, ver avance, exportar).
 * Es una clave compartida simple y basta para el escenario: la plataforma corre
 * en la maquina del investigador durante sesiones presenciales, no expuesta a
 * internet. Lo que si evita es que un participante curioso llegue a /admin y
 * vea el diseno, las soluciones o los datos de otros.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const provided = request.headers['x-admin-key'] || request.query?.adminKey;
    const expected = process.env.ADMIN_KEY;

    if (!expected) {
      throw new UnauthorizedException('ADMIN_KEY no esta configurada en el servidor');
    }
    if (provided !== expected) {
      throw new UnauthorizedException('Clave de administracion invalida');
    }
    return true;
  }
}
