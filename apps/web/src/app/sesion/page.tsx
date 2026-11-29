'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ProtocolState, api, clearToken, fetchDefinitions, fetchState, getToken } from '@/lib/api';
import { flush, startTelemetry } from '@/lib/telemetry';
import { ExerciseScreen } from '@/components/ExerciseScreen';
import {
  BackgroundForm,
  NasaTlxForm,
  PaasForm,
  SusForm,
} from '@/components/Questionnaires';
import { ConsentForm } from '@/components/ConsentForm';
import { Button, Card, Notice, Shell, Spinner } from '@/components/ui';

type Definitions = Awaited<ReturnType<typeof fetchDefinitions>>;

/**
 * Orquestador de la sesion.
 *
 * No guarda el avance del protocolo: en cada paso pregunta al backend "que
 * sigue" y renderiza la pantalla correspondiente. Toda la maquina de estados
 * vive en el servidor, de modo que un refresh del navegador, un cierre
 * accidental de la pestana o una caida de red devuelven al participante
 * exactamente al punto donde quedo, sin adelantar ni repetir nada.
 */
export default function SessionPage() {
  const router = useRouter();
  const [state, setState] = useState<ProtocolState | null>(null);
  const [definitions, setDefinitions] = useState<Definitions | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setState(await fetchState());
    } catch (err) {
      if (err instanceof Error && /401|sesion/i.test(err.message)) {
        clearToken();
        router.replace('/');
        return;
      }
      setError(err instanceof Error ? err.message : 'No se pudo cargar el estado');
    }
  }, [router]);

  useEffect(() => {
    if (!getToken()) {
      router.replace('/');
      return;
    }
    const stop = startTelemetry();
    void fetchDefinitions().then(setDefinitions).catch(() => undefined);
    void refresh();
    return stop;
  }, [refresh, router]);

  const advance = useCallback(() => {
    void flush().then(refresh);
  }, [refresh]);

  if (error) {
    return (
      <Shell>
        <Notice tone="error">{error}</Notice>
        <Button variant="ghost" onClick={() => void refresh()} className="mt-4">
          Reintentar
        </Button>
      </Shell>
    );
  }

  if (!state || !definitions) {
    return (
      <Shell>
        <Spinner label="Preparando la sesion..." />
      </Shell>
    );
  }

  switch (state.step) {
    case 'CONSENT':
      return <ConsentForm participantCode={state.participantCode} onDone={advance} />;

    case 'BACKGROUND':
      return <BackgroundForm fields={definitions.background} onDone={advance} />;

    case 'BLOCK_INTRO':
      return <BlockIntro block={state.block} onDone={advance} />;

    case 'EXERCISE':
      return <ExerciseScreen attempt={state.attempt} onAdvance={advance} />;

    case 'PAAS':
      return <PaasForm paas={definitions.paas} attempt={state.attempt} onDone={advance} />;

    case 'NASA_TLX':
      return (
        <NasaTlxForm items={definitions.nasaTlx} blockId={state.block.id} onDone={advance} />
      );

    case 'PAUSE':
      return <Pause onDone={advance} />;

    case 'SUS':
      return <SusForm items={definitions.sus} onDone={advance} />;

    case 'DONE':
      return <Done />;
  }
}

/**
 * Presentacion de cada bloque.
 *
 * Las condiciones se describen como "otra version de la plataforma" y nunca se
 * nombran ni se califican. Es deliberado: si el participante intuyera cual
 * version "deberia" ser mejor, su desempeno reflejaria esa expectativa y no el
 * efecto de la retroalimentacion (demanda del experimentador).
 */
function BlockIntro({
  block,
  onDone,
}: {
  block: { id: string; index: number; isWarmup: boolean; exerciseCount: number };
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    await api(`/experiment/blocks/${block.id}/start`, { method: 'POST' });
    onDone();
  };

  return (
    <Shell>
      <Card
        title={block.isWarmup ? 'Ejercicio de calentamiento' : `Serie ${block.index} de 2`}
        subtitle={
          block.isWarmup
            ? 'No se puntua. Sirve para que conozcas la interfaz antes de empezar.'
            : block.index === 1
              ? `${block.exerciseCount} ejercicios para practicar, de menor a mayor dificultad. Unos 50 minutos en total.`
              : `${block.exerciseCount} ejercicios en otra version de la plataforma, para ver como el juez ayuda a aprender.`
        }
      >
        <ul className="space-y-2.5 text-sm text-[#c9d1d9]">
          <li>
            · Cada ejercicio tiene su propio limite de tiempo, visible en pantalla. No se puede
            saltar: termina cuando lo resolves o cuando se acaba el tiempo.
          </li>
          <li>· Escribes en Python 3. El codigo para leer la entrada ya viene resuelto.</li>
          <li>
            · Puedes usar &quot;Ejecutar ejemplos&quot; cuantas veces quieras: no cuenta como
            envio.
          </li>
          <li>· Puedes enviar todas las veces que necesites mientras te quede tiempo.</li>
          <li>· No uses buscadores, documentacion externa ni asistentes de IA.</li>
          {!block.isWarmup && (
            <li>
              · Recuerda decir en voz alta lo que vas pensando, aunque sea incompleto.
            </li>
          )}
        </ul>

        <Button onClick={start} disabled={busy} className="mt-6">
          {busy ? 'Preparando...' : 'Empezar'}
        </Button>
      </Card>
    </Shell>
  );
}

/** Pausa obligatoria entre bloques: mitiga la fatiga acumulada. */
function Pause({ onDone }: { onDone: () => void }) {
  const [secondsLeft, setSecondsLeft] = useState(5 * 60);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(interval);
  }, []);

  const done = async () => {
    setBusy(true);
    await api('/experiment/pause/ack', { method: 'POST' });
    onDone();
  };

  return (
    <Shell>
      <Card
        title="Pausa"
        subtitle="Tomate unos minutos antes de la segunda serie. Puedes levantarte, estirarte o tomar agua."
      >
        <p className="font-mono text-3xl tabular-nums text-[#c9d1d9]">
          {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:
          {String(secondsLeft % 60).padStart(2, '0')}
        </p>
        <p className="mt-4 text-sm text-[var(--color-muted)]">
          Cuando estes listo, continua. No es necesario esperar a que el contador llegue a cero.
        </p>
        <Button onClick={done} disabled={busy} className="mt-6">
          {busy ? 'Continuando...' : 'Estoy listo, continuar'}
        </Button>
      </Card>
    </Shell>
  );
}

function Done() {
  useEffect(() => {
    void flush();
  }, []);

  return (
    <Shell>
      <Card title="Listo, terminamos" subtitle="Gracias por participar.">
        <p className="text-sm text-[#c9d1d9]">
          Tus respuestas quedaron guardadas. Ahora la persona que dirige la sesion te va a
          explicar en que consistia el estudio y podras hacer todas las preguntas que quieras.
        </p>
        <p className="mt-4 text-sm text-[var(--color-muted)]">
          Puedes cerrar esta ventana cuando te lo indiquen.
        </p>
      </Card>
    </Shell>
  );
}
