'use client';

import { Feedback, RunResult } from '@/lib/api';

const VERDICT_LABEL: Record<string, string> = {
  ACCEPTED: 'Aceptado',
  WRONG_ANSWER: 'Respuesta incorrecta',
  RUNTIME_ERROR: 'Error de ejecucion',
  TIME_LIMIT_EXCEEDED: 'Tiempo excedido',
  INTERNAL_ERROR: 'Error interno del sistema',
};

const HINT_TITLE: Record<string, string> = {
  FAILING_TEST: 'Que fallo',
  CONCEPTUAL: 'Pista',
  STRATEGIC: 'Otra pista',
};

/**
 * Panel de resultados de un envio.
 *
 * Renderiza exactamente lo que devuelve el backend y nada mas. La logica de la
 * escalera de pistas no vive aqui: el cliente no sabe en que condicion esta ni
 * que informacion existe en la otra, asi que abrir las herramientas del
 * navegador no revela nada de la condicion contraria.
 */
export function FeedbackPanel({ feedback }: { feedback: Feedback }) {
  const accepted = feedback.verdict === 'ACCEPTED';

  return (
    <div className="space-y-4">
      <div
        className={`rounded-lg border px-4 py-3 ${
          accepted
            ? 'border-[#1f5c33] bg-[#06180d] text-[#7ee2a8]'
            : 'border-[#5c2b2b] bg-[#1d0808] text-[#ff9f9f]'
        }`}
      >
        <div className="flex items-baseline justify-between gap-4">
          <span className="font-semibold">
            {VERDICT_LABEL[feedback.verdict] ?? feedback.verdict}
          </span>
          <span className="font-mono text-sm">
            {feedback.testsPassed} / {feedback.testsTotal} casos
          </span>
        </div>
      </div>

      {feedback.failingTest && (
        <div className="rounded-lg border border-[var(--color-edge)] bg-[#11161d] p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
            Caso mas pequeno que falla
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <TestField label="Entrada" value={feedback.failingTest.input} />
            <TestField label="Salida esperada" value={feedback.failingTest.expected} />
            <TestField label="Tu salida" value={feedback.failingTest.got} tone="bad" />
          </div>
        </div>
      )}

      {feedback.errorMessage && (
        <div className="rounded-lg border border-[#5c4a1f] bg-[#1d1806] p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#e3c07b]">
            Mensaje del interprete
          </p>
          <pre className="pre-wrap mt-2 font-mono text-xs text-[#e3c07b]">
            {feedback.errorMessage}
          </pre>
        </div>
      )}

      {feedback.hints?.map((hint) => (
        <div
          key={hint.level}
          className="rounded-lg border border-[#2b4a6b] bg-[#0a1420] px-4 py-3"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-[#7fb3ff]">
            {HINT_TITLE[hint.kind] ?? 'Pista'}
          </p>
          <p className="pre-wrap mt-1.5 text-sm text-[#cfe2ff]">{hint.text}</p>
        </div>
      ))}
    </div>
  );
}

/** Resultado del boton "Ejecutar": solo casos visibles, identico en ambas condiciones. */
export function RunPanel({ run }: { run: RunResult }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-[var(--color-muted)]">
        Casos visibles: {run.testsPassed} de {run.testsTotal} correctos. Esta ejecucion no
        cuenta como envio.
      </p>
      {run.results.map((result) => (
        <div
          key={result.id}
          className={`rounded-lg border p-4 ${
            result.status === 'PASSED'
              ? 'border-[#1f5c33] bg-[#06180d]'
              : 'border-[#5c2b2b] bg-[#1d0808]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-[var(--color-muted)]">{result.id}</span>
            <span
              className={`text-xs font-semibold ${
                result.status === 'PASSED' ? 'text-[#7ee2a8]' : 'text-[#ff9f9f]'
              }`}
            >
              {result.status === 'PASSED' ? 'Correcto' : 'Incorrecto'} · {result.durationMs} ms
            </span>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <TestField label="Entrada" value={result.input} />
            <TestField label="Esperado" value={result.expected} />
            <TestField
              label="Tu salida"
              value={result.got || '[sin salida]'}
              tone={result.status === 'PASSED' ? 'neutral' : 'bad'}
            />
          </div>
          {result.stderr && (
            <pre className="pre-wrap mt-3 font-mono text-xs text-[#e3c07b]">{result.stderr}</pre>
          )}
        </div>
      ))}
    </div>
  );
}

function TestField({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  tone?: 'neutral' | 'bad';
}) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-[var(--color-muted)]">{label}</p>
      <pre
        className={`pre-wrap mt-1 max-h-40 overflow-auto rounded border border-[var(--color-edge)] bg-[#0d1117] p-2 font-mono text-xs ${
          tone === 'bad' ? 'text-[#ff9f9f]' : 'text-[#c9d1d9]'
        }`}
      >
        {value}
      </pre>
    </div>
  );
}
