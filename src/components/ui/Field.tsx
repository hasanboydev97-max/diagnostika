import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';

/**
 * Yorliqli matn maydoni. Yorliq maydonga doim bog'langan (htmlFor/id),
 * izoh va xato ekran o'quvchisiga aria-describedby orqali o'qiladi.
 */
export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
}

const Field = forwardRef<HTMLInputElement, FieldProps>(function Field({ label, hint, error, id, className = '', ...rest }, ref) {
  const autoId = useId();
  const inputId = id || autoId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-medium text-graphite">{label}</label>
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
        className={`h-11 w-full rounded-control border bg-white px-3 text-base text-graphite placeholder:text-muted outline-none transition-colors focus:border-ink focus:ring-4 focus:ring-ink-soft ${error ? 'border-pen' : 'border-line'} ${className}`}
        {...rest}
      />
      {hint && !error && <p id={hintId} className="text-sm text-muted">{hint}</p>}
      {error && <p id={errorId} role="alert" className="text-sm text-pen">{error}</p>}
    </div>
  );
});

export default Field;
