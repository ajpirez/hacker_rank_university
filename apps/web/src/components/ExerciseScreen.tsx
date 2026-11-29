'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AttemptView, Feedback, RunResult, api } from '@/lib/api';
import { createEditWatcher, flush, watchFocus } from '@/lib/telemetry';
import { CodeEditor } from './CodeEditor';
import { FeedbackPanel, RunPanel } from './FeedbackPanel';
import { Button, Notice } from './ui';

const LEVEL_LABEL: Record<string, string> = {
  WARMUP: 'Calentamiento',
  N1: 'Nivel 1 - Facil',
  N2: 'Nivel 2 - Medio',
};

export function ExerciseScreen({
  attempt,
  onAdvance,
}: {
  attempt: AttemptView;
  onAdvance: () => void;
}) {
  const [code, setCode] = useState(attempt.lastCode || attempt.exercise.starterCode);
  const [remainingMs, setRemainingMs] = useState(attempt.remainingMs);
  const [busy, setBusy] = useState<'run' | 'submit' | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [run, setRun] = useState<RunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [solved, setSolved] = useState(false);
  const codeRef = useRef(code);

  codeRef.current = code;

  // Un ejercicio nuevo reinicia todo el estado local: si no, el panel de
  // resultados del ejercicio anterior quedaria visible en el siguiente.
  useEffect(() => {
    setCode(attempt.lastCode || attempt.exercise.starterCode);
    setRemainingMs(attempt.remainingMs);
    setFeedback(null);
    setRun(null);
    setError(null);
    setSolved(false);
  }, [attempt.id, attempt.exercise.starterCode, attempt.lastCode, attempt.remainingMs]);

  // Cronometro visual. La autoridad del tiempo es el servidor: cuando este
  // contador llega a cero solo se pide el paso siguiente, y es el backend el que
  // decide si el intento quedo cerrado por tiempo.
  useEffect(() => {
    if (solved) return;
    const interval = setInterval(() => {
      setRemainingMs((previous) => {
        const next = previous - 1000;
        if (next <= 0) {
          clearInterval(interval);
          void flush().then(onAdvance);
          return 0;
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [attempt.id, solved, onAdvance]);

  // Un solo observador de edicion por ejercicio: se recrea al cambiar de
  // intento y se cierra al desmontar, para que la ultima ventana de actividad
  // alcance a emitirse antes de pasar al ejercicio siguiente.
  const editWatcher = useMemo(() => createEditWatcher(attempt.id), [attempt.id]);
  useEffect(() => () => editWatcher.dispose(), [editWatcher]);

  useEffect(() => watchFocus(attempt.id), [attempt.id]);

  // Autoguardado, para poder reconstruir una sesion interrumpida.
  useEffect(() => {
    const interval = setInterval(() => {
      void api(`/experiment/attempts/${attempt.id}/draft`, {
        method: 'POST',
        body: JSON.stringify({ code: codeRef.current }),
      }).catch(() => undefined);
    }, 15_000);
    return () => clearInterval(interval);
  }, [attempt.id]);

  const onCodeChange = (next: string) => {
    setCode(next);
    editWatcher.onCodeChange(next);
  };

  const doRun = async () => {
    setBusy('run');
    setError(null);
    setFeedback(null);
    try {
      setRun(
        await api<RunResult>(`/attempts/${attempt.id}/run`, {
          method: 'POST',
          body: JSON.stringify({ code }),
        }),
      );
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(null);
    }
  };

  const doSubmit = async () => {
    setBusy('submit');
    setError(null);
    setRun(null);
    try {
      const result = await api<{ attemptNo: number; feedback: Feedback; solved: boolean }>(
        `/attempts/${attempt.id}/submit`,
        { method: 'POST', body: JSON.stringify({ code }) },
      );
      setFeedback(result.feedback);
      setSolved(result.solved);
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(null);
    }
  };

  const handleError = (err: unknown) => {
    const message = err instanceof Error ? err.message : 'Ocurrio un error';
    setError(message);
    // El backend cierra el intento cuando vence el plazo; si eso paso, el paso
    // siguiente lo determina el servidor y no tiene sentido reintentar aqui.
    if (/tiempo|cerrado/i.test(message)) void flush().then(onAdvance);
  };

  const advance = async () => {
    await flush();
    onAdvance();
  };

  const { exercise } = attempt;
  const lowTime = remainingMs < 60_000;

  return (
    <div className="flex h-screen flex-col">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-edge)] px-6 py-3">
        <div className="flex items-baseline gap-3">
          <span className="rounded bg-[#1f2733] px-2 py-0.5 text-xs font-medium text-[#9fb4d0]">
            {LEVEL_LABEL[exercise.level] ?? exercise.level}
          </span>
          <h1 className="text-base font-semibold">{exercise.title}</h1>
          {!attempt.isWarmup && (
            <span className="text-xs text-[var(--color-muted)]">
              Ejercicio {attempt.orderIndex + 1} de {attempt.exerciseCount}
            </span>
          )}
        </div>
        <div className="flex items-center gap-4">
          <span
            className={`font-mono text-sm tabular-nums ${
              lowTime ? 'text-[#ff9f9f]' : 'text-[var(--color-muted)]'
            }`}
          >
            {formatTime(remainingMs)}
          </span>
          {solved ? (
            <Button onClick={() => void advance()}>Continuar</Button>
          ) : (
            <span className="text-xs text-[var(--color-muted)]">
              Termina cuando lo resolves o cuando se acaba el tiempo.
            </span>
          )}
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <aside className="min-h-0 overflow-y-auto border-r border-[var(--color-edge)] p-6">
          <p className="pre-wrap text-sm leading-relaxed text-[#c9d1d9]">{exercise.statement}</p>

          <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
            Formato de entrada
          </h3>
          <p className="pre-wrap mt-1.5 text-sm text-[#c9d1d9]">{exercise.inputFormat}</p>

          <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
            Formato de salida
          </h3>
          <p className="pre-wrap mt-1.5 text-sm text-[#c9d1d9]">{exercise.outputFormat}</p>

          <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
            Ejemplos
          </h3>
          <div className="mt-2 space-y-3">
            {exercise.visibleTests.map((test) => (
              <div
                key={test.id}
                className="rounded-lg border border-[var(--color-edge)] bg-[#11161d] p-3"
              >
                <p className="text-[11px] uppercase tracking-wide text-[var(--color-muted)]">
                  Entrada
                </p>
                <pre className="pre-wrap mt-1 font-mono text-xs text-[#c9d1d9]">{test.input}</pre>
                <p className="mt-2 text-[11px] uppercase tracking-wide text-[var(--color-muted)]">
                  Salida
                </p>
                <pre className="pre-wrap mt-1 font-mono text-xs text-[#c9d1d9]">
                  {test.expected}
                </pre>
              </div>
            ))}
          </div>

          <p className="mt-6 text-xs text-[var(--color-muted)]">
            Al enviar, tu solucion se evalua contra {exercise.totalTests} casos de prueba, de los
            cuales {exercise.visibleTests.length} son los ejemplos que ves aqui. Puedes enviar
            todas las veces que quieras mientras te quede tiempo.
          </p>
        </aside>

        <section className="grid min-h-0 grid-rows-[minmax(0,1fr)_auto]">
          <div className="min-h-0 border-b border-[var(--color-edge)]">
            <CodeEditor value={code} onChange={onCodeChange} readOnly={solved} />
          </div>

          <div className="max-h-[45vh] min-h-0 overflow-y-auto p-5">
            <div className="flex items-center gap-3">
              <Button variant="ghost" onClick={doRun} disabled={busy !== null || solved}>
                {busy === 'run' ? 'Ejecutando...' : 'Ejecutar ejemplos'}
              </Button>
              <Button onClick={doSubmit} disabled={busy !== null || solved}>
                {busy === 'submit' ? 'Evaluando...' : 'Enviar'}
              </Button>
              <span className="text-xs text-[var(--color-muted)]">Python 3</span>
            </div>

            <div className="mt-4 space-y-4">
              {error && <Notice tone="error">{error}</Notice>}
              {solved && (
                <Notice tone="success">
                  Resolviste el ejercicio. Presiona &quot;Continuar&quot; para seguir.
                </Notice>
              )}
              {feedback && <FeedbackPanel feedback={feedback} />}
              {run && <RunPanel run={run} />}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
