import type { HTMLAttributes } from 'react';

/** Kartochka: oq fon, ingichka chiziq, 12 px burchak. `raised` — bosiladigan kartochka uchun soya. */
export default function Card({ raised = false, className = '', ...rest }: HTMLAttributes<HTMLDivElement> & { raised?: boolean }) {
  return (
    <div
      className={`rounded-card border border-line bg-white ${raised ? 'shadow-sm transition-shadow hover:shadow-md' : ''} ${className}`}
      {...rest}
    />
  );
}
