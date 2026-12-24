import { type KeyboardEvent } from 'react';
import { Bug as BugIcon, Check, Droplets, Shovel, Sprout, Sun, Umbrella } from 'lucide-react';
import { PLANTS, moistureAfter, type PlantKind, type Plot, type Weather } from '../../../games/garden/engine';

interface Props {
  kind: PlantKind;
  plot: Plot;
  weather: Weather;
  phase: 'plant' | 'care' | 'wait';
  planted: boolean;
  canShade: boolean;
  forecast: boolean;
  onPlant: () => void;
  onPourStart: () => void;
  onPourEnd: () => void;
  /** Bosib turib bo'lmaydigan qurilmalar (ekran o'quvchi) uchun bir porsiya suv */
  onSip: () => void;
  onShade: () => void;
  onWeed: () => void;
  onBug: () => void;
}

const BTN = 'flex min-h-11 w-full cursor-pointer select-none items-center justify-center gap-1.5 rounded-xl border-2 px-1.5 text-sm font-semibold leading-tight transition-[transform,box-shadow] duration-75 enabled:active:translate-y-[3px] enabled:active:!shadow-none disabled:cursor-default disabled:opacity-50 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink [-webkit-touch-callout:none]';

export default function PlotCard({ kind, plot, weather, phase, planted, canShade, forecast, onPlant, onPourStart, onPourEnd, onSip, onShade, onWeed, onBug }: Props) {
  const p = PLANTS[kind];
  const [lo, hi] = p.zone;
  const m = Math.round(plot.moisture);
  const later = Math.round(moistureAfter(plot.moisture, plot.shade, weather));
  const showLater = forecast && later !== m;
  const off = phase !== 'care';

  const key = (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) onPourStart(); } };

  return (
    <section className="flex min-w-0 flex-1 flex-col rounded-[20px] border-2 border-line bg-white p-2 sm:max-w-60 sm:p-3" aria-label={p.name}>
      <h2 className="truncate text-center font-display text-sm font-semibold sm:text-lg">{p.name}</h2>
      {phase === 'plant' ? (
        <button type="button" className={`${BTN} mt-2 border-[#13512E] bg-[#1E7A46] text-white`} style={{ boxShadow: '0 4px 0 #13512E' }} disabled={planted} onClick={onPlant}>
          {planted ? <Check className="h-5 w-5" aria-hidden="true" /> : <Sprout className="h-5 w-5" aria-hidden="true" />}{planted ? 'Ekildi' : 'Ekish'}
        </button>
      ) : (
        <>
          <p className="flex items-center justify-center gap-1 text-sm text-muted">
            {p.light === 'soya' ? <Umbrella className="h-4 w-4 shrink-0" aria-hidden="true" /> : <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />}<span>{p.light === 'soya' ? 'Soya' : 'Quyosh'}<span className="hidden sm:inline">ni sevadi</span></span>
          </p>
          <div className="relative mb-2.5 mt-2 h-5 rounded-lg bg-[#EADBC8]" role="meter" aria-label="Tuproq namligi" aria-valuemin={0} aria-valuemax={100} aria-valuenow={m}
            aria-valuetext={`${m} foiz, kerakli oraliq ${lo} dan ${hi} gacha${showLater ? `, kechqurun ${later} bo'ladi` : ''}`}>
            <span className="absolute inset-y-0 left-0 rounded-l-lg bg-[#4C9FD6]" style={{ width: `${m}%`, borderRadius: m > 97 ? 8 : undefined }} />
            <span className="absolute -inset-y-1 rounded-md border-[3px] border-[#1E7A46] bg-[#1E7A46]/15" style={{ left: `${lo}%`, width: `${hi - lo}%` }} />
            {showLater && <span className="absolute -inset-y-1.5 w-1 -translate-x-1/2 rounded-full bg-graphite" style={{ left: `${later}%` }} />}
          </div>
          <div className="space-y-2">
            <button type="button" disabled={off} className={`${BTN} touch-none border-[#1F5F8B] bg-[#2C7DB5] text-white`} style={{ boxShadow: '0 4px 0 #1F5F8B' }}
              onPointerDown={e => { if (!e.button) { e.currentTarget.setPointerCapture(e.pointerId); onPourStart(); } }} onPointerUp={onPourEnd} onPointerCancel={onPourEnd} onLostPointerCapture={onPourEnd}
              onKeyDown={key} onKeyUp={e => { e.preventDefault(); onPourEnd(); }} onBlur={onPourEnd} onContextMenu={e => e.preventDefault()}
              onClick={e => { if (e.detail === 0) onSip(); }}>
              <Droplets className="h-5 w-5 shrink-0" aria-hidden="true" />Suv
            </button>
            {canShade && (
              <button type="button" disabled={off} aria-pressed={plot.shade} onClick={onShade} className={`${BTN} ${plot.shade ? 'border-[#B4501E] bg-[#FBEDE4] text-[#7A3312]' : 'border-line bg-white text-graphite'}`} style={{ boxShadow: `0 4px 0 ${plot.shade ? '#B4501E' : '#D5DCE6'}` }}>
                <Umbrella className="h-5 w-5 shrink-0 max-[374px]:hidden" aria-hidden="true" />Soyabon
              </button>
            )}
            {plot.weeds > 0 && (
              <button type="button" disabled={off} onClick={onWeed} aria-label={`Begona o'tni yulish, ${plot.weeds} ta`} className={`${BTN} border-line bg-white text-graphite`} style={{ boxShadow: '0 4px 0 #D5DCE6' }}>
                <Shovel className="h-5 w-5 shrink-0 max-[374px]:hidden" aria-hidden="true" /><span>O't{plot.weeds > 1 ? ` (${plot.weeds})` : ''}</span>
              </button>
            )}
            {plot.bug && (
              <button type="button" disabled={off} onClick={onBug} aria-label={plot.bug === 'qurt' ? 'Qurtni olish' : 'Xonqizini olish'} className={`${BTN} border-line bg-white text-graphite`} style={{ boxShadow: '0 4px 0 #D5DCE6' }}>
                <BugIcon className="h-5 w-5 shrink-0 max-[374px]:hidden" aria-hidden="true" /><span>{plot.bug === 'qurt' ? 'Qurt' : 'Xonqizi'}</span>
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
