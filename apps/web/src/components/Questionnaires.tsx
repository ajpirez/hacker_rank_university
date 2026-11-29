'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { Button, Card, Notice, Shell } from './ui';

// --- Antecedentes -----------------------------------------------------------

export function BackgroundForm({
  fields,
  onDone,
}: {
  fields: any[];
  onDone: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (id: string, value: unknown) => setAnswers((prev) => ({ ...prev, [id]: value }));

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/questionnaires/background', {
        method: 'POST',
        body: JSON.stringify({ answers }),
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar');
      setBusy(false);
    }
  };

  return (
    <Shell>
      <h1 className="text-xl font-semibold">Antes de empezar</h1>
      <p className="mt-2 text-sm text-[var(--color-muted)]">
        Estas respuestas sirven para describir al grupo de participantes en conjunto. No se
        asocian a tu nombre: la sesion se identifica solo con tu codigo.
      </p>

      <Card className="mt-6">
        <div className="space-y-5">
          {fields.map((field) => (
            <div key={field.id}>
              <label className="block text-sm font-medium" htmlFor={field.id}>
                {field.label}
                {field.optional && (
                  <span className="ml-2 text-xs text-[var(--color-muted)]">(opcional)</span>
                )}
              </label>

              {field.type === 'select' ? (
                <select
                  id={field.id}
                  value={(answers[field.id] as string) ?? ''}
                  onChange={(event) => set(field.id, event.target.value)}
                  className="mt-2 w-full rounded-lg border border-[var(--color-edge)] bg-[#0d1117] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]"
                >
                  <option value="">Selecciona una opcion</option>
                  {field.options.map((option: string) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              ) : field.type === 'scale' ? (
                <ScaleInput
                  min={field.min}
                  max={field.max}
                  value={answers[field.id] as number | undefined}
                  onChange={(value) => set(field.id, value)}
                />
              ) : (
                <input
                  id={field.id}
                  type={field.type === 'number' ? 'number' : 'text'}
                  min={field.min}
                  max={field.max}
                  value={(answers[field.id] as string) ?? ''}
                  onChange={(event) =>
                    set(
                      field.id,
                      field.type === 'number'
                        ? event.target.value === ''
                          ? ''
                          : Number(event.target.value)
                        : event.target.value,
                    )
                  }
                  className="mt-2 w-full rounded-lg border border-[var(--color-edge)] bg-[#0d1117] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]"
                />
              )}
            </div>
          ))}
        </div>

        {error && (
          <div className="mt-5">
            <Notice tone="error">{error}</Notice>
          </div>
        )}
        <Button onClick={submit} disabled={busy} className="mt-6">
          {busy ? 'Guardando...' : 'Continuar'}
        </Button>
      </Card>
    </Shell>
  );
}

// --- Escala de esfuerzo mental de Paas --------------------------------------

export function PaasForm({
  paas,
  attempt,
  onDone,
}: {
  paas: any;
  attempt: { id: string; exerciseTitle: string; outcome: string | null };
  onDone: () => void;
}) {
  const [score, setScore] = useState<number | null>(null);
  const [seenBefore, setSeenBefore] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (score === null || seenBefore === null) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/experiment/attempts/${attempt.id}/paas`, {
        method: 'POST',
        body: JSON.stringify({ paasScore: score, seenBefore }),
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar');
      setBusy(false);
    }
  };

  return (
    <Shell>
      <p className="text-sm text-[var(--color-muted)]">
        {attempt.outcome === 'SOLVED'
          ? 'Resolviste el ejercicio'
          : attempt.outcome === 'TIMEOUT'
            ? 'Se agoto el tiempo del ejercicio'
            : 'Pasaste al siguiente ejercicio'}
        : {attempt.exerciseTitle}
      </p>

      <Card className="mt-5" title={paas.question}>
        <div className="space-y-2">
          {Object.entries(paas.anchors).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setScore(Number(value))}
              className={`flex w-full items-center gap-3 rounded-lg border px-4 py-2.5 text-left text-sm transition ${
                score === Number(value)
                  ? 'border-[var(--color-accent)] bg-[#0a1420]'
                  : 'border-[var(--color-edge)] hover:border-[var(--color-muted)]'
              }`}
            >
              <span className="w-5 font-mono text-[var(--color-muted)]">{value}</span>
              <span>{label as string}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card className="mt-4" title={paas.seenBefore.question}>
        <div className="flex flex-wrap gap-2">
          {paas.seenBefore.options.map((option: { value: string; label: string }) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setSeenBefore(option.value)}
              className={`rounded-lg border px-4 py-2 text-sm transition ${
                seenBefore === option.value
                  ? 'border-[var(--color-accent)] bg-[#0a1420]'
                  : 'border-[var(--color-edge)] hover:border-[var(--color-muted)]'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </Card>

      {error && (
        <div className="mt-5">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <Button
        onClick={submit}
        disabled={busy || score === null || seenBefore === null}
        className="mt-6"
      >
        {busy ? 'Guardando...' : 'Continuar'}
      </Button>
    </Shell>
  );
}

// --- NASA-TLX RAW -----------------------------------------------------------

export function NasaTlxForm({
  items,
  blockId,
  onDone,
}: {
  items: any[];
  blockId: string;
  onDone: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const complete = items.every((item) => Number.isInteger(answers[item.id]));

  const mark = (id: string, value: number) => {
    setAnswers((prev) => ({ ...prev, [id]: value }));
  };

  const submit = async () => {
    if (!complete) return;
    setBusy(true);
    setError(null);
    try {
      await api('/questionnaires/nasa-tlx', {
        method: 'POST',
        body: JSON.stringify({ blockId, answers }),
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar');
      setBusy(false);
    }
  };

  return (
    <Shell>
      <h1 className="text-xl font-semibold">Como fue esta serie de ejercicios</h1>
      <p className="mt-2 text-sm text-[var(--color-muted)]">
        Mueve cada control de 0 a 20 hasta la posicion que mejor describa tu experiencia en los
        dos ejercicios que acabas de hacer. 0 es el extremo izquierdo y 20 el derecho.
      </p>

      <Card className="mt-6">
        <div className="space-y-7">
          {items.map((item) => {
            const marked = Number.isInteger(answers[item.id]);
            return (
              <div key={item.id}>
                <label className="block text-sm" htmlFor={item.id}>
                  {item.text}
                </label>
                <input
                  id={item.id}
                  type="range"
                  min={item.min}
                  max={item.max}
                  step={item.step}
                  value={marked ? answers[item.id] : item.min}
                  onChange={(event) => mark(item.id, Number(event.target.value))}
                  onPointerUp={(event) =>
                    mark(item.id, Number((event.currentTarget as HTMLInputElement).value))
                  }
                  className="mt-3 w-full accent-[var(--color-accent)]"
                />
                <div className="mt-1 flex justify-between text-xs text-[var(--color-muted)]">
                  <span>
                    {item.min} {item.lowAnchor}
                  </span>
                  <span className="font-mono text-[#c9d1d9]">{marked ? answers[item.id] : '—'}</span>
                  <span>
                    {item.highAnchor} {item.max}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {error && (
          <div className="mt-5">
            <Notice tone="error">{error}</Notice>
          </div>
        )}
        <Button onClick={submit} disabled={busy || !complete} className="mt-7">
          {busy ? 'Guardando...' : 'Continuar'}
        </Button>
      </Card>
    </Shell>
  );
}

// --- System Usability Scale -------------------------------------------------

const SUS_LABELS = [
  'Muy en desacuerdo',
  'En desacuerdo',
  'Neutral',
  'De acuerdo',
  'Muy de acuerdo',
];

export function SusForm({ items, onDone }: { items: any[]; onDone: () => void }) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const complete = items.every((item) => answers[item.id] !== undefined);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/questionnaires/sus', { method: 'POST', body: JSON.stringify({ answers }) });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar');
      setBusy(false);
    }
  };

  return (
    <Shell>
      <h1 className="text-xl font-semibold">Sobre la plataforma</h1>
      <p className="mt-2 text-sm text-[var(--color-muted)]">
        Estas preguntas son sobre la plataforma en general, no sobre los ejercicios. Indica que
        tan de acuerdo estas con cada afirmacion.
      </p>

      <Card className="mt-6">
        <div className="space-y-6">
          {items.map((item, index) => (
            <div key={item.id}>
              <p className="text-sm">
                <span className="mr-2 text-[var(--color-muted)]">{index + 1}.</span>
                {item.text}
              </p>
              <div className="mt-2.5 grid grid-cols-5 gap-1.5">
                {SUS_LABELS.map((label, position) => {
                  const value = position + 1;
                  const active = answers[item.id] === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setAnswers((prev) => ({ ...prev, [item.id]: value }))}
                      className={`rounded-lg border px-1 py-2 text-[11px] leading-tight transition ${
                        active
                          ? 'border-[var(--color-accent)] bg-[#0a1420] text-[#cfe2ff]'
                          : 'border-[var(--color-edge)] text-[var(--color-muted)] hover:border-[var(--color-muted)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {error && (
          <div className="mt-5">
            <Notice tone="error">{error}</Notice>
          </div>
        )}
        <Button onClick={submit} disabled={busy || !complete} className="mt-7">
          {busy ? 'Guardando...' : 'Finalizar'}
        </Button>
      </Card>
    </Shell>
  );
}

// --- Auxiliar ---------------------------------------------------------------

function ScaleInput({
  min,
  max,
  value,
  onChange,
}: {
  min: number;
  max: number;
  value?: number;
  onChange: (value: number) => void;
}) {
  const options = Array.from({ length: max - min + 1 }, (_, index) => min + index);
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          className={`size-9 rounded-lg border text-sm transition ${
            value === option
              ? 'border-[var(--color-accent)] bg-[#0a1420] text-[#cfe2ff]'
              : 'border-[var(--color-edge)] text-[var(--color-muted)] hover:border-[var(--color-muted)]'
          }`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
