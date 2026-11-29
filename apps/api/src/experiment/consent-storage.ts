import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

export const CANONICAL_CONSENT_NAME = 'Consentimiento_Informado_CodeArena.docx';
const CANONICAL_CONSENT_PATH = resolve(process.cwd(), '..', '..', CANONICAL_CONSENT_NAME);

const ROOT = resolve(process.cwd(), 'data', 'consents');

export function decodeBase64(value: string): Buffer {
  const cleaned = value.replace(/^data:[^;]+;base64,/, '').replace(/\s/g, '');
  return Buffer.from(cleaned, 'base64');
}

export function isDocx(buffer: Buffer): boolean {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  );
}

export function isPng(buffer: Buffer): boolean {
  return (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  );
}

export function sha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

/** El mismo .docx para todas las personas. No lo sube el participante. */
export async function readCanonicalConsent(): Promise<Buffer> {
  return readFile(CANONICAL_CONSENT_PATH);
}

const execFileAsync = promisify(execFile);
const BROWSER_SCRIPT = resolve(process.cwd(), 'scripts', 'consent-browser-docx.py');
const BROWSER_DOCX = resolve(process.cwd(), 'data', 'consent-browser.docx');

let browserCache: { hash: string; bytes: Buffer } | null = null;

/**
 * El membrete USACH está en un EMF, que el navegador no dibuja. Esta copia
 * cambia solo ese dibujo a PNG para que la página se vea como el Word.
 * Al firmar no se copia el .docx: el oficial queda en la raíz del proyecto.
 */
export async function readBrowserConsent(): Promise<Buffer> {
  const original = await readCanonicalConsent();
  const hash = sha256(original);
  if (browserCache?.hash === hash) return browserCache.bytes;

  await mkdir(resolve(process.cwd(), 'data'), { recursive: true });
  await execFileAsync('python', [BROWSER_SCRIPT, CANONICAL_CONSENT_PATH, BROWSER_DOCX], {
    windowsHide: true,
  });
  const bytes = await readFile(BROWSER_DOCX);
  browserCache = { hash, bytes };
  return bytes;
}

/** Guarda solo la firma. El .docx es el mismo para todas las personas y no se copia. */
export async function storeSignature(sessionId: string, png: Buffer) {
  const dir = join(ROOT, sessionId);
  await mkdir(dir, { recursive: true });
  const signaturePath = join(dir, 'firma.png');
  await writeFile(signaturePath, png);
  return { signaturePath };
}
