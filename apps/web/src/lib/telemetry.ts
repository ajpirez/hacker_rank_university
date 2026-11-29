import { API_URL, getToken } from './api';

/**
 * Cliente de telemetria con cola local.
 *
 * Los eventos se acumulan en memoria y se envian agrupados cada pocos segundos,
 * de modo que una perdida momentanea de red no deje huecos en los datos. Si un
 * envio falla, el lote vuelve a la cola en vez de descartarse.
 *
 * El reloj que se guarda aqui es el del navegador y es solo referencial: el
 * analisis usa el timestamp que pone el servidor al recibir el evento.
 */

/** Contrato del cliente: mismos types que el backend, sin codigo fuente. */
type ClientTelemetryPayload = {
  keystroke_batch: { windowMs: number; charsAdded: number; charsDeleted: number };
  idle_gap: { durationMs: number };
  focus_lost: { durationMs: number };
  problem_ended: { reason: string };
};

type ClientTelemetryType = keyof ClientTelemetryPayload;

interface QueuedEvent<T extends ClientTelemetryType = ClientTelemetryType> {
  type: T;
  attemptId?: string | null;
  payload: ClientTelemetryPayload[T];
  clientTs: number;
}

const FLUSH_INTERVAL_MS = 5000;
/** Ventana de agregacion de la actividad de edicion. */
const KEYSTROKE_WINDOW_MS = 10_000;
/** Inactividad a partir de la cual se registra una pausa. */
const IDLE_THRESHOLD_MS = 60_000;

let queue: QueuedEvent[] = [];
let flushTimer: ReturnType<typeof setInterval> | null = null;

export function track<T extends ClientTelemetryType>(
  type: T,
  attemptId: string | null | undefined,
  payload: ClientTelemetryPayload[T],
) {
  queue.push({ type, attemptId: attemptId ?? null, payload, clientTs: Date.now() });
}

export async function flush(): Promise<void> {
  if (queue.length === 0) return;
  const token = getToken();
  if (!token) return;

  const batch = queue;
  queue = [];

  try {
    const response = await fetch(`${API_URL}/telemetry/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ events: batch }),
      keepalive: true,
    });
    if (!response.ok) throw new Error(String(response.status));
  } catch {
    // Reencolar al principio para conservar el orden de los eventos.
    queue = [...batch, ...queue];
  }
}

export function startTelemetry(): () => void {
  if (flushTimer) clearInterval(flushTimer);
  flushTimer = setInterval(() => void flush(), FLUSH_INTERVAL_MS);

  const onHide = () => void flush();
  window.addEventListener('pagehide', onHide);
  window.addEventListener('beforeunload', onHide);

  return () => {
    if (flushTimer) clearInterval(flushTimer);
    flushTimer = null;
    window.removeEventListener('pagehide', onHide);
    window.removeEventListener('beforeunload', onHide);
    void flush();
  };
}

/**
 * Observa la actividad de edicion de un ejercicio y emite:
 *  - `keystroke_batch` por cada ventana de 10 s con actividad (alimenta VD6,
 *    el tiempo activo de edicion, que permite separar razonar de escribir);
 *  - `idle_gap` cuando el participante pasa mas de un minuto sin escribir, lo
 *    que ancla los episodios de bloqueo del analisis cualitativo a un instante
 *    verificable de la sesion.
 *
 * Nunca se registra el contenido pulsacion por pulsacion: solo los agregados de
 * caracteres agregados y borrados, por minimizacion de datos.
 */
export function createEditWatcher(attemptId: string) {
  let charsAdded = 0;
  let charsDeleted = 0;
  let windowStart: number | null = null;
  let lastActivity: number | null = null;
  let previousLength: number | null = null;

  const closeWindow = () => {
    if (windowStart === null || lastActivity === null) return;
    track('keystroke_batch', attemptId, {
      windowMs: Math.min(KEYSTROKE_WINDOW_MS, Math.max(1, lastActivity - windowStart)),
      charsAdded,
      charsDeleted,
    });
    windowStart = null;
    charsAdded = 0;
    charsDeleted = 0;
  };

  const interval = setInterval(() => {
    const now = Date.now();
    if (windowStart !== null && now - windowStart >= KEYSTROKE_WINDOW_MS) closeWindow();
    if (lastActivity !== null && now - lastActivity >= IDLE_THRESHOLD_MS) {
      track('idle_gap', attemptId, { durationMs: now - lastActivity });
      lastActivity = now;
    }
  }, 1000);

  return {
    onCodeChange(code: string) {
      const now = Date.now();
      const length = code.length;

      if (previousLength !== null) {
        const delta = length - previousLength;
        if (delta >= 0) charsAdded += delta;
        else charsDeleted += -delta;
      }
      previousLength = length;

      if (windowStart === null) windowStart = now;
      lastActivity = now;
    },
    dispose() {
      clearInterval(interval);
      closeWindow();
    },
  };
}

/**
 * Registra las perdidas de foco de la ventana. Sirve para detectar distraccion
 * o consulta de recursos externos, que el protocolo prohibe: si un participante
 * sale de la pantalla durante minutos, su tiempo de resolucion deja de ser
 * comparable y hay que marcarlo en el analisis de sensibilidad.
 */
export function watchFocus(attemptId: string): () => void {
  let hiddenAt: number | null = null;

  const onVisibility = () => {
    if (document.hidden) {
      hiddenAt = Date.now();
    } else if (hiddenAt !== null) {
      track('focus_lost', attemptId, { durationMs: Date.now() - hiddenAt });
      hiddenAt = null;
    }
  };

  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    if (hiddenAt !== null) track('focus_lost', attemptId, { durationMs: Date.now() - hiddenAt });
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
