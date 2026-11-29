'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, setToken } from '@/lib/api';
import { Button, Card, Notice, Shell } from '@/components/ui';

export default function LoginPage() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!code.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ token: string; participantCode: string; resumed: boolean }>(
        '/experiment/session',
        { method: 'POST', body: JSON.stringify({ code }), auth: false },
      );
      setToken(result.token);
      router.push('/sesion');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar la sesion');
      setBusy(false);
    }
  };

  return (
    <Shell>
      <div className="mx-auto max-w-md">
        <h1 className="text-2xl font-semibold">CodeArena</h1>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Ejercicios para practicar en un curso. Se evalua como el juez automatico
          ayuda a aprender, no tu habilidad.
        </p>
        {/* <p className="mt-1 text-xs text-[var(--color-muted)]">
          La sesion dura unos 50 minutos: calentamiento, dos series de 2 ejercicios
          (facil y medio) y cuestionarios cortos. Al entrar vas a leer el consentimiento
          y firmarlo, antes de los ejercicios.
        </p> */}

        <Card className="mt-8">
          <label className="block text-sm font-medium" htmlFor="code">
            Codigo de participante
          </label>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            Te lo entrega la persona que dirige la sesion.
          </p>
          <input
            id="code"
            value={code}
            autoFocus
            autoComplete="off"
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            onKeyDown={(event) => event.key === 'Enter' && void submit()}
            placeholder="P01"
            className="mt-3 w-full rounded-lg border border-[var(--color-edge)] bg-[#0d1117] px-3 py-2 font-mono tracking-widest outline-none focus:border-[var(--color-accent)]"
          />

          {error && (
            <div className="mt-4">
              <Notice tone="error">{error}</Notice>
            </div>
          )}

          <Button onClick={submit} disabled={busy || !code.trim()} className="mt-5 w-full">
            {busy ? 'Iniciando...' : 'Comenzar'}
          </Button>
        </Card>

        {/* <p className="mt-6 text-center text-xs text-[var(--color-muted)]">
          Tu participacion es voluntaria y anonima. Es una practica educativa: se
          evalua como el juez ayuda a aprender, no un filtro laboral.
        </p> */}
      </div>
    </Shell>
  );
}
