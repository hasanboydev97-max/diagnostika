import type { ChangeEvent, FormEvent, ReactNode } from 'react';
import Button from './Button';

/**
 * Jonli test va duel uchun bitta kirish shakli: PIN kod va ism.
 * Tugma doim faol — bo'sh maydonni yuborishda chaqiruvchi aniq xabar beradi.
 */
export default function PinJoinForm({
  idPrefix, eyebrow, title, pin, onPinChange, name, onNameChange, onSubmit, busy = false, submitLabel, busyLabel = 'Ulanmoqda', autoFocus = true,
}: {
  idPrefix: string;
  eyebrow: ReactNode;
  title: ReactNode;
  pin: string;
  onPinChange: (value: string) => void;
  name: string;
  onNameChange: (value: string) => void;
  onSubmit: (e: FormEvent) => void;
  busy?: boolean;
  submitLabel: string;
  busyLabel?: string;
  autoFocus?: boolean;
}) {
  const input = 'h-14 w-full rounded-control border border-line bg-white px-4 text-center text-graphite outline-none transition-colors focus:border-ink focus:ring-4 focus:ring-ink-soft disabled:cursor-not-allowed disabled:opacity-60';
  return (
    <div className="w-full">
      <div className="mb-10 text-center">
        <p className="mb-2 text-sm font-medium text-muted">{eyebrow}</p>
        <h1 className="text-3xl font-medium tracking-tight text-graphite">{title}</h1>
      </div>
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-pin`} className="block text-sm font-medium text-graphite">PIN kod</label>
          <input
            id={`${idPrefix}-pin`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={pin}
            onChange={(e: ChangeEvent<HTMLInputElement>) => onPinChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
            disabled={busy}
            maxLength={6}
            placeholder="000000"
            autoFocus={autoFocus}
            className={`${input} font-mono text-2xl tracking-[0.4em]`}
          />
          <p className="text-sm text-muted">6 xonali kodni o'qituvchingiz ekranda ko'rsatadi.</p>
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-name`} className="block text-sm font-medium text-graphite">Ism va familiya</label>
          <input
            id={`${idPrefix}-name`}
            type="text"
            autoComplete="name"
            value={name}
            onChange={e => onNameChange(e.target.value)}
            disabled={busy}
            maxLength={40}
            placeholder="Ali Valiyev"
            className={`${input} text-lg`}
          />
        </div>
        <Button type="submit" size="lg" fullWidth loading={busy}>
          {busy ? busyLabel : submitLabel}
        </Button>
      </form>
    </div>
  );
}
