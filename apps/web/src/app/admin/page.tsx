'use client';

import { useCallback, useEffect, useState } from 'react';
import { API_URL } from '@/lib/api';
import { Button, Card, Notice, Shell, Spinner } from '@/components/ui';

const KEY_STORAGE = 'codearena.adminKey';

interface AttemptSummary {
  level: string;
  exercise: string;
  outcome: string | null;
  submissions: number;
  maxHintLevel: number;
  paasScore: number | null;
}

interface Overview {
  code: string;
  sequence: string;
  isPilot: boolean;
  notes: string | null;
  session: {
    id: string;
    stage: string;
    startedAt: string;
    endedAt: string | null;
    consentSigned?: boolean;
    blocks: {
      index: number;
      feedbackMode: string;
      exerciseSet: string;
      attempts: AttemptSummary[];
    }[];
  } | null;
}

interface Design {
  sequences: { sequence: string; participants: number; plan: any[] }[];
  completedSessions: number;
  exercises: {
    slug: string;
    set: string;
    level: string;
    pairKey: string;
    title: string;
    timeLimitSec: number;
    totalTests: number;
    visibleTests: number;
  }[];
}

export default function AdminPage() {
  const [adminKey, setAdminKey] = useState('');
  const [authed, setAuthed] = useState(false);
  const [overview, setOverview] = useState<Overview[] | null>(null);
  const [design, setDesign] = useState<Design | null>(null);
  const [health, setHealth] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const stored = window.localStorage.getItem(KEY_STORAGE);
    if (stored) {
      setAdminKey(stored);
      setAuthed(true);
    }
  }, []);

  const request = useCallback(
    async <T,>(path: string, init?: RequestInit): Promise<T> => {
      const response = await fetch(`${API_URL}${path}`, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
          ...(init?.headers as Record<string, string>),
        },
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body?.message ?? `Error ${response.status}`);
      }
      return response.json();
    },
    [adminKey],
  );

  const load = useCallback(async () => {
    setError(null);
    try {
      const [ov, ds] = await Promise.all([
        request<Overview[]>('/admin/overview'),
        request<Design>('/admin/design'),
      ]);
      setOverview(ov);
      setDesign(ds);
      window.localStorage.setItem(KEY_STORAGE, adminKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar');
      setAuthed(false);
    }
  }, [request, adminKey]);

  useEffect(() => {
    if (authed) void load();
  }, [authed, load]);

  const createParticipant = async (isPilot: boolean) => {
    try {
      await request('/admin/participants', {
        method: 'POST',
        body: JSON.stringify({ isPilot }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear');
    }
  };

  const checkHealth = async () => {
    setHealth(null);
    try {
      const response = await fetch(`${API_URL}/health`);
      setHealth(await response.json());
    } catch {
      setHealth({ status: 'unreachable' });
    }
  };

  if (!authed) {
    return (
      <Shell>
        <Card title="Panel del moderador" subtitle="Ingresa la clave de administracion.">
          <input
            type="password"
            value={adminKey}
            onChange={(event) => setAdminKey(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && setAuthed(true)}
            placeholder="ADMIN_KEY"
            className="w-full rounded-lg border border-[var(--color-edge)] bg-[#0d1117] px-3 py-2 font-mono text-sm outline-none focus:border-[var(--color-accent)]"
          />
          {error && (
            <div className="mt-4">
              <Notice tone="error">{error}</Notice>
            </div>
          )}
          <Button onClick={() => setAuthed(true)} disabled={!adminKey} className="mt-5">
            Entrar
          </Button>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell wide>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">Panel del moderador</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => void load()}>
            Actualizar
          </Button>
          <Button variant="ghost" onClick={() => void checkHealth()}>
            Probar el juez
          </Button>
          <Button variant="ghost" onClick={() => void createParticipant(false)}>
            Nuevo participante
          </Button>
          <Button variant="ghost" onClick={() => void createParticipant(true)}>
            Nuevo del piloto
          </Button>
        </div>
      </div>

      <p className="mt-3 max-w-3xl text-sm text-[var(--color-muted)]">
        El consentimiento es el mismo archivo para todas las personas. Al entrar lo lee y lo
        firma en la web, antes de los ejercicios. Conserva tambien el ejemplar en papel.
        El participante no puede saltar ejercicios: los resuelve o se vence el tiempo.
      </p>

      {error && (
        <div className="mt-5">
          <Notice tone="error">{error}</Notice>
        </div>
      )}

      {health && (
        <div className="mt-5">
          <Notice tone={health.status === 'ok' ? 'success' : 'error'}>
            Juez: {health.status}
            {health.runner ? ` · runner "${health.runner}"` : ''}
            {health.runnerLatencyMs !== undefined ? ` · ${health.runnerLatencyMs} ms` : ''}
            {health.runnerStderr ? ` · ${health.runnerStderr}` : ''}
          </Notice>
        </div>
      )}

      {!overview || !design ? (
        <div className="mt-8">
          <Spinner />
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {design.sequences.map((sequence) => (
              <Card key={sequence.sequence}>
                <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
                  {sequence.sequence}
                </p>
                <p className="mt-1 text-2xl font-semibold">{sequence.participants}</p>
                <p className="mt-2 text-xs text-[var(--color-muted)]">
                  {sequence.plan
                    .filter((block: any) => block.index > 0)
                    .map((block: any) => `B${block.index}: ${block.feedbackMode}`)
                    .join('  ·  ')}
                </p>
              </Card>
            ))}
            <Card>
              <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
                Sesiones completas
              </p>
              <p className="mt-1 text-2xl font-semibold">{design.completedSessions}</p>
              <p className="mt-2 text-xs text-[var(--color-muted)]">Sin contar el piloto</p>
            </Card>
          </div>

          {design.sequences.some(
            (s) => Math.abs(s.participants - design.sequences[0].participants) > 1,
          ) && (
            <div className="mt-4">
              <Notice tone="warn">
                Las secuencias estan desbalanceadas. El contrabalanceo exige que SEC_A y SEC_B
                tengan la misma cantidad de participantes (a lo mas uno de diferencia).
              </Notice>
            </div>
          )}

          <h2 className="mt-10 text-lg font-semibold">Participantes</h2>
          <div className="mt-4 space-y-3">
            {overview.map((participant) => (
              <ParticipantRow key={participant.code} participant={participant} />
            ))}
          </div>

          <h2 className="mt-10 text-lg font-semibold">Exportar datos</h2>
          <Card className="mt-4">
            <p className="text-sm text-[var(--color-muted)]">
              <span className="text-[#c9d1d9]">attempts.csv</span> es la tabla principal del
              analisis: una fila por participante, condicion y nivel, con las metricas ya
              derivadas. Las demas contienen los datos en bruto para auditar o recalcular.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {['attempts', 'sessions', 'submissions', 'events', 'questionnaires', 'consents'].map(
                (table) => (
                  <a
                    key={table}
                    href={`${API_URL}/admin/export/${table}.csv?adminKey=${encodeURIComponent(adminKey)}`}
                    className="rounded-lg border border-[var(--color-edge)] px-4 py-2 text-sm hover:border-[var(--color-muted)]"
                  >
                    {table}.csv
                  </a>
                ),
              )}
            </div>
          </Card>

          <h2 className="mt-10 text-lg font-semibold">Catalogo de ejercicios</h2>
          <Card className="mt-4">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-[var(--color-muted)]">
                  <tr>
                    <th className="pb-2 pr-4">Conjunto</th>
                    <th className="pb-2 pr-4">Nivel</th>
                    <th className="pb-2 pr-4">Par</th>
                    <th className="pb-2 pr-4">Ejercicio</th>
                    <th className="pb-2 pr-4">Limite</th>
                    <th className="pb-2">Casos</th>
                  </tr>
                </thead>
                <tbody>
                  {design.exercises.map((exercise) => (
                    <tr key={exercise.slug} className="border-t border-[var(--color-edge)]">
                      <td className="py-2 pr-4 font-mono text-xs">{exercise.set}</td>
                      <td className="py-2 pr-4">{exercise.level}</td>
                      <td className="py-2 pr-4 font-mono text-xs text-[var(--color-muted)]">
                        {exercise.pairKey}
                      </td>
                      <td className="py-2 pr-4">{exercise.title}</td>
                      <td className="py-2 pr-4">{Math.round(exercise.timeLimitSec / 60)} min</td>
                      <td className="py-2">
                        {exercise.totalTests} ({exercise.visibleTests} visibles)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </Shell>
  );
}

function ParticipantRow({ participant }: { participant: Overview }) {
  const session = participant.session;

  return (
    <div className="rounded-xl border border-[var(--color-edge)] bg-[var(--color-panel)] p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-mono text-sm font-semibold">{participant.code}</span>
        <span className="rounded bg-[#1f2733] px-2 py-0.5 text-xs text-[#9fb4d0]">
          {participant.sequence}
        </span>
        {participant.isPilot && (
          <span className="rounded bg-[#3a2f10] px-2 py-0.5 text-xs text-[#e3c07b]">piloto</span>
        )}
        <span className="text-xs text-[var(--color-muted)]">
          {!session
            ? 'sin iniciar'
            : session.endedAt
              ? 'sesion completa'
              : `en curso · paso ${session.stage}`}
          {session?.consentSigned ? ' · consentimiento firmado' : session ? ' · sin consentimiento' : ''}
        </span>
      </div>

      {session && (
        <div className="mt-4 grid gap-3 lg:grid-cols-3">
          {session.blocks.map((block) => (
            <div
              key={block.index}
              className="rounded-lg border border-[var(--color-edge)] bg-[#11161d] p-3"
            >
              <p className="text-xs text-[var(--color-muted)]">
                {block.index === 0 ? 'Calentamiento' : `Bloque ${block.index}`} ·{' '}
                <span className="font-mono">{block.feedbackMode}</span> ·{' '}
                <span className="font-mono">{block.exerciseSet}</span>
              </p>
              <div className="mt-2 space-y-1.5">
                {block.attempts.map((attempt, index) => (
                  <div key={index} className="flex items-center justify-between text-xs">
                    <span className="text-[#c9d1d9]">
                      {attempt.level} · {attempt.exercise}
                    </span>
                    <span
                      className={
                        attempt.outcome === 'SOLVED'
                          ? 'text-[#7ee2a8]'
                          : attempt.outcome
                            ? 'text-[#ff9f9f]'
                            : 'text-[var(--color-muted)]'
                      }
                    >
                      {attempt.outcome ?? 'pendiente'} · {attempt.submissions} envios
                      {block.feedbackMode === 'PROG' ? ` · pista ${attempt.maxHintLevel}` : ''}
                      {attempt.paasScore !== null ? ` · Paas ${attempt.paasScore}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
