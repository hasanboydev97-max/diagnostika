import { useState } from 'react';
import { MONEY_STYLE } from '../../../games/shop/money';
import { som } from '../../../games/shop/engine';
import { PressButton } from '../journey/PressButton';

const MAX_NOTES = 14;

interface Props {
  drawer: number[];
  disabled: boolean;
  onGive: (notes: number[]) => void;
}

/** Kassa: pullarni bosib qaytim yig'iladi, yig'ilgan pul bosilsa — kassaga qaytadi */
export default function ChangeTray({ drawer, disabled, onGive }: Props) {
  const [notes, setNotes] = useState<number[]>([]);
  const sum = notes.reduce((a, b) => a + b, 0);
  const full = notes.length >= MAX_NOTES;
  return (
    <div className="mt-2 w-full">
      <div className="rounded-2xl border-2 border-dashed border-[#1E6B52] bg-[#E6F4EC] flex items-center gap-2 p-2">
        <div className="order-2 flex shrink-0 flex-col text-right">
          <span className="text-sm font-semibold text-[#13512E]">Qaytim</span>
          <span className="font-display text-lg font-semibold sm:text-2xl tabular-nums text-[#13512E]" aria-live="polite">{som(sum)} so'm</span>
        </div>
        <div className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {notes.length === 0 && <p className="text-sm text-[#13512E]">Pastdagi pullarni bosing</p>}
          {notes.map((n, i) => (
            <button key={i} type="button" disabled={disabled} onClick={() => setNotes(l => l.filter((_, k) => k !== i))} aria-label={`${som(n)} so'mni qaytarib olish`}
              className="h-11 min-w-11 cursor-pointer rounded-lg px-2.5 text-sm font-semibold tabular-nums text-white focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
              style={{ backgroundColor: MONEY_STYLE[n].color }}>{som(n)}</button>
          ))}
        </div>
      </div>
      <div className="mt-2 grid grid-cols-4 gap-2" role="group" aria-label="Kassadagi pullar">
        {drawer.map(n => (
          <button key={n} type="button" disabled={disabled || full} onClick={() => setNotes(l => [...l, n])} aria-label={`${som(n)} so'm qo'shish`}
            className="min-h-12 cursor-pointer rounded-xl font-display text-base sm:text-lg font-semibold tabular-nums text-white transition-[transform,box-shadow] duration-75 enabled:active:translate-y-[4px] enabled:active:!shadow-none disabled:cursor-default disabled:opacity-60 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
            style={{ backgroundColor: MONEY_STYLE[n].color, boxShadow: `0 4px 0 ${MONEY_STYLE[n].lip}` }}>{som(n)}</button>
        ))}
      </div>
      <div className="sticky bottom-0 -mx-1 mt-2 grid grid-cols-[1fr_2fr] gap-2.5 bg-paper px-1 pb-3 pt-2">
        <PressButton variant="quiet" disabled={disabled || !notes.length} onClick={() => setNotes([])} className="!px-2">Tozalash</PressButton>
        <PressButton color="#1E7A46" lip="#13512E" disabled={disabled || !notes.length} onClick={() => onGive(notes)}>Qaytimni berish</PressButton>
      </div>
    </div>
  );
}
