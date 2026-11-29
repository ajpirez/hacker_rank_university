import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TelemetryType } from '../common/enums';
import {
  isTelemetryType,
  sanitizeTelemetryPayload,
  TelemetryPayload,
} from '../common/telemetry.types';

export interface IncomingEvent {
  type: string;
  attemptId?: string | null;
  payload?: Record<string, unknown>;
  /** Reloj del navegador. Se guarda, pero el analisis usa el del servidor. */
  clientTs?: string | number | null;
}

@Injectable()
export class TelemetryService {
  private readonly logger = new Logger(TelemetryService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Registra un evento originado en el servidor. */
  async record<T extends TelemetryType>(
    sessionId: string,
    type: T,
    attemptId: string | null,
    payload: TelemetryPayload<T>,
  ) {
    const clean = sanitizeTelemetryPayload(type, payload) ?? {};
    await this.prisma.telemetryEvent
      .create({
        data: { sessionId, type, attemptId, payload: JSON.stringify(clean) },
      })
      .catch((err) => {
        // La telemetria nunca debe tumbar el flujo de la sesion: si falla la
        // escritura de un evento se pierde ese dato, no la sesion del participante.
        this.logger.error(`No se pudo registrar el evento ${type}: ${err}`);
      });
  }

  /**
   * Ingesta por lotes desde el navegador. El cliente acumula eventos en una cola
   * local y los envia agrupados, de modo que una perdida momentanea de red no
   * deje huecos en los datos.
   */
  async ingestBatch(sessionId: string, events: IncomingEvent[]) {
    if (!Array.isArray(events) || events.length === 0) return { accepted: 0 };

    // Tope defensivo: un cliente con un bug no debe poder inflar la base.
    const batch = events.slice(0, 500);
    const rows: {
      sessionId: string;
      type: string;
      attemptId: string | null;
      payload: string;
      clientTs: Date | null;
    }[] = [];
    for (const event of batch) {
      const type = String(event.type ?? '').slice(0, 64);
      if (!isTelemetryType(type)) continue;
      const payload = sanitizeTelemetryPayload(type, event.payload ?? {});
      if (payload === null) continue;
      rows.push({
        sessionId,
        type,
        attemptId: event.attemptId ?? null,
        payload: JSON.stringify(payload),
        clientTs: parseClientTs(event.clientTs),
      });
    }

    if (rows.length === 0) return { accepted: 0 };
    await this.prisma.telemetryEvent.createMany({ data: rows });
    return { accepted: rows.length };
  }
}

function parseClientTs(value: IncomingEvent['clientTs']): Date | null {
  if (value === null || value === undefined) return null;
  const date = typeof value === 'number' ? new Date(value) : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
}
