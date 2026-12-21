import { forwardRef, type ButtonHTMLAttributes } from 'react';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Asosiy rang va pastki «lab» rangi (bosilganda tugma pastga cho'kadi) */
  color?: string;
  lip?: string;
  variant?: 'solid' | 'quiet';
  size?: 'md' | 'lg';
}

/**
 * O'yinlar bo'limining yirik, bosiladigan tugmasi: pastida qalin «lab», bosilganda cho'kadi.
 * Harakatni kamaytirish yoqilgan bo'lsa ham ishlaydi (faqat siljish, animatsiya yo'q).
 */
export const PressButton = forwardRef<HTMLButtonElement, Props>(function PressButton(
  { color = '#1F3A93', lip = '#14275F', variant = 'solid', size = 'lg', className = '', style, children, ...rest },
  ref,
) {
  const solid = variant === 'solid';
  return (
    <button
      ref={ref}
      type="button"
      {...rest}
      style={solid ? { backgroundColor: color, boxShadow: `0 5px 0 ${lip}`, ...style } : { boxShadow: '0 4px 0 #D5DCE6', ...style }}
      className={`inline-flex w-full items-center justify-center gap-2 rounded-2xl font-semibold transition-[transform,box-shadow] duration-75
        ${size === 'lg' ? 'min-h-13 px-6 text-base' : 'min-h-11 px-4 text-sm'}
        ${solid ? 'text-white' : 'border-2 border-line bg-white text-graphite hover:bg-paper'}
        active:translate-y-[4px] active:!shadow-none disabled:cursor-not-allowed disabled:opacity-50 disabled:active:translate-y-0
        focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ink cursor-pointer ${className}`}
    >
      {children}
    </button>
  );
});

export default PressButton;
