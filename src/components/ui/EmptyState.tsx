import type { ReactNode } from 'react';

/**
 * Bo'sh holat: nima uchun bo'shligini va keyingi qadamni aytadi.
 * `action` — odatda bitta asosiy tugma.
 */
export default function EmptyState({ icon, title, children, action, className = '' }: {
  icon?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col items-center gap-3 px-6 py-12 text-center ${className}`}>
      {icon && <div className="flex h-12 w-12 items-center justify-center rounded-card bg-ink-soft text-ink" aria-hidden="true">{icon}</div>}
      <h2 className="font-sans text-lg font-semibold tracking-normal text-graphite">{title}</h2>
      {children && <p className="max-w-sm text-base text-muted">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
