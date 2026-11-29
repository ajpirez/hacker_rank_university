'use client';

import { PointerEvent, useEffect, useRef, useState } from 'react';
import { renderAsync } from 'docx-preview';
import { API_URL, api, getToken } from '@/lib/api';
import { Button, Card, Notice, Shell, Spinner } from './ui';

/**
 * El membrete USACH es un dibujo de página completa detrás del texto.
 * El visor lo deja en el flujo y empuja el documento. Aquí se fija a cada
 * hoja, con el logo y el pie en su sitio, y el texto encima.
 */
function fitConsentDocument(root: HTMLElement) {
  root.querySelectorAll('section.docx').forEach((section) => {
    const page = section as HTMLElement;
    page.style.position = 'relative';
    page.querySelectorAll('img').forEach((img) => {
      const height = Number.parseFloat(img.style.height);
      if (!(height > 400)) return;
      const wrapper = img.parentElement;
      page.prepend(img);
      if (wrapper && wrapper !== page && wrapper.childElementCount === 0) wrapper.remove();
      img.style.position = 'absolute';
      img.style.top = '0';
      img.style.left = '0';
      img.style.width = '100%';
      img.style.height = `${height}pt`;
      img.style.maxWidth = 'none';
      img.style.objectFit = 'fill';
      img.style.zIndex = '0';
      img.style.pointerEvents = 'none';
      img.style.margin = '0';
    });
    page.querySelectorAll<HTMLElement>(':scope > header, :scope > footer, :scope > article').forEach((el) => {
      el.style.position = 'relative';
      el.style.zIndex = '1';
      el.style.background = 'transparent';
    });
    page.querySelectorAll('svg').forEach((svg) => {
      const style = svg.getAttribute('style') ?? '';
      if (!style.includes('top-margin-area')) return;
      const top = svg.style.marginTop || '0pt';
      const left = svg.style.marginLeft || '0pt';
      page.appendChild(svg);
      svg.style.position = 'absolute';
      svg.style.margin = '0';
      svg.style.top = top;
      svg.style.left = left;
      svg.style.zIndex = '2';
    });
    paginateLetterhead(page);
  });
}

function paginateLetterhead(page: HTMLElement) {
  const letterhead = page.querySelector(':scope > img');
  if (!(letterhead instanceof HTMLImageElement)) return;
  const pageHeight = letterhead.offsetHeight;
  if (!pageHeight) return;
  const topGap = 96;
  const bottomGap = 120;
  const blocks = [...page.querySelectorAll<HTMLElement>(':scope > article > *')];
  let pageIndex = 0;
  blocks.forEach((block) => {
    const top = block.getBoundingClientRect().top - page.getBoundingClientRect().top;
    const limit = pageIndex * pageHeight + pageHeight - bottomGap;
    if (top <= limit) return;
    pageIndex += 1;
    const extra = pageIndex * pageHeight + topGap - top;
    if (extra > 0) block.style.marginTop = `${extra}px`;
  });
  for (let i = 1; i <= pageIndex; i += 1) {
    const clone = letterhead.cloneNode(true);
    if (!(clone instanceof HTMLElement)) continue;
    clone.style.top = `${i * pageHeight}px`;
    page.appendChild(clone);
  }
}

function SignaturePad({ onChange }: { onChange: (png: string | null) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);

  const prepare = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 640;
    const height = canvas.clientHeight || 160;
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  useEffect(() => {
    prepare();
  }, []);

  const hasInk = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return false;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] < 250 || data[i + 1] < 250 || data[i + 2] < 250) return true;
    }
    return false;
  };

  const emit = () => {
    const canvas = canvasRef.current;
    onChange(canvas && hasInk() ? canvas.toDataURL('image/png') : null);
  };

  const point = (event: PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const clear = () => {
    prepare();
    onChange(null);
  };

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label className="text-sm font-medium" htmlFor="firma">
          Firma del documento
        </label>
        <button type="button" className="text-xs text-[var(--color-muted)] underline" onClick={clear}>
          Borrar
        </button>
      </div>
      <canvas
        id="firma"
        ref={canvasRef}
        className="mt-2 h-40 w-full touch-none rounded-lg border border-[var(--color-edge)] bg-white"
        onPointerDown={(event) => {
          drawing.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          last.current = point(event);
        }}
        onPointerMove={(event) => {
          if (!drawing.current || !last.current) return;
          const ctx = canvasRef.current?.getContext('2d');
          const next = point(event);
          if (!ctx) return;
          ctx.beginPath();
          ctx.moveTo(last.current.x, last.current.y);
          ctx.lineTo(next.x, next.y);
          ctx.stroke();
          last.current = next;
        }}
        onPointerUp={() => {
          drawing.current = false;
          last.current = null;
          emit();
        }}
        onPointerLeave={() => {
          if (!drawing.current) return;
          drawing.current = false;
          last.current = null;
          emit();
        }}
      />
    </div>
  );
}

export function ConsentForm({
  participantCode,
  onDone,
}: {
  participantCode: string;
  onDone: () => void;
}) {
  const documentRef = useRef<HTMLDivElement>(null);
  const [documentError, setDocumentError] = useState<string | null>(null);
  const [documentReady, setDocumentReady] = useState(false);
  const [name, setName] = useState('');
  const [signature, setSignature] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const token = getToken();
      const response = await fetch(`${API_URL}/experiment/consent/document`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) throw new Error('No se pudo abrir el consentimiento');
      const buffer = await response.arrayBuffer();
      if (cancelled || !documentRef.current) return;
      documentRef.current.innerHTML = '';
      await renderAsync(buffer, documentRef.current, undefined, {
        className: 'docx',
        inWrapper: true,
      });
      if (!cancelled) {
        fitConsentDocument(documentRef.current);
        setDocumentReady(true);
      }
    };
    load().catch((err) => {
      if (!cancelled) {
        setDocumentError(err instanceof Error ? err.message : 'No se pudo abrir el consentimiento');
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const missing = [
    !documentReady ? 'el documento' : null,
    name.trim().length < 3 ? 'tu nombre' : null,
    !signature ? 'la firma' : null,
  ].filter(Boolean);

  const submit = async () => {
    if (missing.length > 0 || !signature) return;
    setBusy(true);
    setError(null);
    try {
      await api('/experiment/consent', {
        method: 'POST',
        body: JSON.stringify({
          participantName: name.trim(),
          signaturePngBase64: signature,
        }),
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la firma');
      setBusy(false);
    }
  };

  return (
    <Shell wide>
      <h1 className="text-xl font-semibold">Consentimiento informado</h1>
      <p className="mt-2 text-sm text-[var(--color-muted)]">
        Lee el documento y firmalo al final. Es el mismo para todas las personas. Sin la firma la
        sesion no comienza. Tu codigo es <span className="font-mono">{participantCode}</span>.
      </p>

      <div className="mt-6 overflow-hidden rounded-xl border border-[var(--color-edge)] bg-white">
        {!documentReady && !documentError && (
          <div className="p-6">
            <Spinner label="Abriendo el documento..." />
          </div>
        )}
        {documentError && (
          <div className="p-6">
            <Notice tone="error">{documentError}</Notice>
          </div>
        )}
        <div
          ref={documentRef}
          className="max-h-[70vh] overflow-auto bg-[#d8dde3] text-black [&_.docx-wrapper]:bg-[#d8dde3] [&_.docx-wrapper]:py-4 [&_section.docx]:mx-auto [&_section.docx]:bg-white [&_section.docx]:shadow"
        />
      </div>

      <Card className="mt-6">
        <label className="block text-sm font-medium" htmlFor="participant-name">
          Nombre
        </label>
        <input
          id="participant-name"
          value={name}
          autoComplete="name"
          onChange={(event) => setName(event.target.value)}
          className="mt-2 w-full rounded-lg border border-[var(--color-edge)] bg-[#0d1117] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]"
        />
        <div className="mt-6">
          <SignaturePad onChange={setSignature} />
        </div>
        <p className="mt-4 text-sm text-[var(--color-muted)]">
          Fecha: {new Date().toLocaleDateString('es-CL')}
        </p>
        {missing.length > 0 && (
          <p className="mt-4 text-xs text-[var(--color-muted)]">Falta: {missing.join(', ')}.</p>
        )}
        {error && (
          <div className="mt-4">
            <Notice tone="error">{error}</Notice>
          </div>
        )}
        <Button onClick={() => void submit()} disabled={busy || missing.length > 0} className="mt-6">
          {busy ? 'Guardando...' : 'Firmar y continuar'}
        </Button>
      </Card>
    </Shell>
  );
}
