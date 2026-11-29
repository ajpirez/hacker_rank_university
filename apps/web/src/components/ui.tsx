'use client';

import { ReactNode } from 'react';

export function Card({
  title,
  subtitle,
  children,
  className = '',
}: {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-xl border border-[var(--color-edge)] bg-[var(--color-panel)] p-6 ${className}`}
    >
      {title && <h2 className="text-lg font-semibold">{title}</h2>}
      {subtitle && <p className="mt-1 text-sm text-[var(--color-muted)]">{subtitle}</p>}
      {(title || subtitle) && <div className="mt-5" />}
      {children}
    </section>
  );
}

export function Button({
  children,
  onClick,
  disabled,
  variant = 'primary',
  type = 'button',
  className = '',
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'ghost' | 'danger';
  type?: 'button' | 'submit';
  className?: string;
}) {
  const styles = {
    primary: 'bg-[var(--color-accent)] text-white hover:brightness-110',
    ghost:
      'border border-[var(--color-edge)] text-[#e6edf3] hover:border-[var(--color-muted)] bg-transparent',
    danger: 'border border-[#5c2b2b] text-[#ff9f9f] hover:border-[#ff9f9f] bg-transparent',
  }[variant];

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`rounded-lg px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${styles} ${className}`}
    >
      {children}
    </button>
  );
}

export function Shell({
  children,
  header,
  wide = false,
}: {
  children: ReactNode;
  header?: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="min-h-screen">
      {header}
      <main className={`mx-auto w-full px-6 py-8 ${wide ? 'max-w-[1600px]' : 'max-w-3xl'}`}>
        {children}
      </main>
    </div>
  );
}

export function Notice({
  children,
  tone = 'info',
}: {
  children: ReactNode;
  tone?: 'info' | 'warn' | 'error' | 'success';
}) {
  const styles = {
    info: 'border-[var(--color-edge)] bg-[#11161d] text-[#c9d1d9]',
    warn: 'border-[#5c4a1f] bg-[#1d1806] text-[#e3c07b]',
    error: 'border-[#5c2b2b] bg-[#1d0808] text-[#ff9f9f]',
    success: 'border-[#1f5c33] bg-[#06180d] text-[#7ee2a8]',
  }[tone];

  return <div className={`rounded-lg border px-4 py-3 text-sm ${styles}`}>{children}</div>;
}

export function Spinner({ label = 'Cargando...' }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-sm text-[var(--color-muted)]">
      <span className="size-4 animate-spin rounded-full border-2 border-[var(--color-edge)] border-t-[var(--color-accent)]" />
      {label}
    </div>
  );
}
