import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, Users } from 'lucide-react';
import confetti from 'canvas-confetti';
import { GameScreen, LevelList, PAPER, Panel, ResultPanel, StartPanel } from '../../components/games/kit/GameKit';
import GameHeader, { HeaderStat } from '../../components/games/ui/GameHeader';
import ShopStage, { type ShopStageHandle } from '../../components/games/shop/ShopStage';
import ChangeTray from '../../components/games/shop/ChangeTray';
import { CUSTOMERS, LEVELS, LIVES, drawerFor, levelOf, makeOrder, productById, som, starsFor, type Order } from '../../games/shop/engine';
import { finishStage } from '../../lib/journey';
import { defaultPlayerName, markGameStart, recordGameAnswer } from '../../lib/gameClass';
import { gameSound } from '../../utils/gameSound';

const GAME_ID = 'dokoncha';
const STORAGE = 'hb_shop_stages';

/** wait — harakat ketmoqda; total — jami summa so'raladi; change — qaytim beriladi */
type Step = 'wait' | 'total' | 'change';
interface Saved { unlocked: number; stars: Record<number, number> }

const loadSaved = (): Saved => {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE) || 'null');
    return { unlocked: Math.min(LEVELS.length, Math.max(1, Number(s?.unlocked) || 1)), stars: s?.stars || {} };
  } catch { return { unlocked: 1, stars: {} }; }
};

/** Bitta dona xaridda jami so'ralmaydi: u narxning o'zi */
const needsTotal = (o: Order) => o.lines.length > 1 || o.lines[0].qty > 1;

interface Game { id: number; level: number; orders: Order[]; first: number }

export default function Shop() {
  const navigate = useNavigate();
  const stage = useRef<ShopStageHandle>(null);
  const [name, setName] = useState(defaultPlayerName);
  const [muted, setMuted] = useState(gameSound.getMuted());
  const [saved, setSaved] = useState(loadSaved);
  const [game, setGame] = useState<Game | null>(null);
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState<Step>('wait');
  const [totalKnown, setTotalKnown] = useState(false);
  const [paid, setPaid] = useState(false);
  const [wrong, setWrong] = useState<number[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [caption, setCaption] = useState('');
  const [result, setResult] = useState<'won' | 'lost' | null>(null);
  /** Shu savolga birinchi urinishmi (statistikaga faqat birinchisi yoziladi) */
  const firstTry = useRef(true);
  /** Eskirgan harakat natijasi yangi o'yinga ta'sir qilmasin */
  const token = useRef(0);

  const order = game?.orders[index];
  const toggleMute = () => setMuted(gameSound.toggleMute());

  const start = (level: number) => {
    token.current++;
    setGame({ id: Date.now(), level, orders: Array.from({ length: CUSTOMERS }, () => makeOrder(level, Math.random)), first: Math.floor(Math.random() * 6) });
    setIndex(0); setMistakes(0); setResult(null);
    markGameStart(GAME_ID);
    gameSound.playStart();
  };
  const toMenu = () => { token.current++; setGame(null); setResult(null); };

  // 3D sahna fayli boshlash oynasidayoq yuklanadi
  useEffect(() => { void import('../../games/shop/scene').catch(() => {}); }, []);

  const takePayment = async (o: Order, t: number) => {
    setStep('wait');
    setCaption(`Mijoz ${som(o.paid)} so'm beryapti`);
    await stage.current?.pay(o.paid);
    if (token.current !== t) return;
    firstTry.current = true;
    setPaid(true);
    setCaption('Qaytimini bering');
    setStep('change');
  };
  const payRef = useRef(takePayment);
  payRef.current = takePayment;

  // Yangi xaridor
  useEffect(() => {
    if (!game) return;
    const o = game.orders[index];
    const t = ++token.current;
    setStep('wait'); setTotalKnown(!needsTotal(o)); setPaid(false); setWrong([]);
    setCaption('Assalomu alaykum!');
    void (async () => {
      await stage.current?.enter(game.first + index, o);
      if (token.current !== t) return;
      if (!needsTotal(o)) { void payRef.current(o, t); return; }
      firstTry.current = true;
      setCaption("Hammasi qancha bo'ldi?");
      setStep('total');
    })();
    // Hisoblagich ataylab tozalash paytidagi qiymatdan oshiriladi
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return () => { token.current++; };
  }, [game, index]);

  const mark = (isCorrect: boolean) => {
    if (firstTry.current && game) recordGameAnswer({ gameId: GAME_ID, isCorrect, subject: 'Matematika', topic: levelOf(game.level).name });
    firstTry.current = false;
  };
  const miss = (text: string) => {
    mark(false);
    gameSound.playWrong();
    stage.current?.puzzled();
    setCaption(text);
    const n = mistakes + 1;
    setMistakes(n);
    if (n >= LIVES) { token.current++; setStep('wait'); setResult('lost'); }
  };

  const pickTotal = (n: number) => {
    if (!order || step !== 'total' || wrong.includes(n)) return;
    if (n !== order.total) { setWrong(w => [...w, n]); miss("Unday emas. Narxlarni yana bir qo'shib ko'ring"); return; }
    mark(true);
    gameSound.playCorrect();
    stage.current?.pleased();
    setTotalKnown(true);
    void takePayment(order, token.current);
  };
  const pickRef = useRef(pickTotal);
  pickRef.current = pickTotal;

  const giveChange = async (notes: number[]) => {
    if (!order || !game || step !== 'change') return;
    const sum = notes.reduce((a, b) => a + b, 0);
    if (sum !== order.change) { miss(sum < order.change ? 'Bu kam. Yana hisoblab ko\'ring' : "Bu ko'p. Yana hisoblab ko'ring"); return; }
    mark(true);
    gameSound.playCorrect();
    setStep('wait');
    setCaption('Rahmat! Xayr!');
    const t = token.current;
    await stage.current?.serve(notes);
    if (token.current !== t) return;
    if (index + 1 < CUSTOMERS) setIndex(index + 1); else setResult('won');
  };

  // Jami summa: 1–4 raqamlari bilan ham tanlanadi
  useEffect(() => {
    if (step !== 'total' || !order) return;
    const onKey = (e: KeyboardEvent) => { const n = order.options[Number(e.key) - 1]; if (n !== undefined) pickRef.current(n); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, order]);

  const stars = starsFor(mistakes);
  useEffect(() => {
    if (!result || !game) return;
    if (result === 'won') {
      gameSound.playVictory();
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) confetti({ particleCount: 130, spread: 85, origin: { y: 0.4 } });
      setSaved(p => {
        const next = { unlocked: Math.max(p.unlocked, Math.min(LEVELS.length, game.level + 1)), stars: { ...p.stars, [game.level]: Math.max(p.stars[game.level] || 0, stars) } };
        try { localStorage.setItem(STORAGE, JSON.stringify(next)); } catch { /* yopiq */ }
        return next;
      });
    } else gameSound.playGameOver();
    const t = setTimeout(() => finishStage(GAME_ID, result === 'won' ? stars : 0), 1200);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  if (!game || !order) {
    return (
      <GameScreen gameId={GAME_ID} muted={muted} onToggleMute={toggleMute}>
        <StartPanel gameId={GAME_ID} name={name} onName={setName}
          intro={`Siz sotuvchisiz. Xaridlar narxini qo'shing va qaytimni to'g'ri bering. ${CUSTOMERS} ta mijoz keladi, shoshilmang: vaqt cheklanmagan.`}>
          <LevelList gameId={GAME_ID} levels={LEVELS} unlocked={saved.unlocked} stars={saved.stars} disabled={!name.trim()} onPlay={start} />
        </StartPanel>
      </GameScreen>
    );
  }

  const lives = LIVES - mistakes;
  const helper = levelOf(game.level).helper;
  return (
    <div className="flex min-h-[100dvh] flex-col font-sans text-graphite" style={PAPER}>
      <GameHeader gameId={GAME_ID} muted={muted} onToggleMute={toggleMute}>
        <HeaderStat icon={<Users className="h-4 w-4" aria-hidden="true" />}><span aria-label={`${index + 1}-mijoz, ${CUSTOMERS} tadan`}>{index + 1}/{CUSTOMERS}</span></HeaderStat>
        <HeaderStat tone={lives <= 1 ? 'warn' : 'default'} icon={<Heart className="h-4 w-4 fill-pen text-pen" aria-hidden="true" />}><span aria-label={`${lives} ta jon qoldi`}>{lives}</span></HeaderStat>
      </GameHeader>
      <ShopStage ref={stage} caption={caption} />

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center px-3 pb-8 pt-3 sm:px-4 sm:pt-4">
        {result ? (
          <ResultPanel gameId={GAME_ID} passed={result === 'won'} stars={result === 'won' ? stars : 0}
            title={result === 'won' ? 'Savdo yakunlandi' : "Do'kon yopildi"}
            text={result === 'won' ? `${CUSTOMERS} ta mijoz xursand ketdi, ${mistakes} ta xato.`
              : totalKnown ? `To'g'ri javob: ${som(order.paid)} − ${som(order.total)} = ${som(order.change)} so'm.` : `To'g'ri javob: jami ${som(order.total)} so'm.`}
            primary={result === 'lost' ? { label: 'Qayta urinish', onClick: () => start(game.level) }
              : game.level < LEVELS.length ? { label: 'Keyingi bosqich', onClick: () => start(game.level + 1) } : { label: "O'yinlarga qaytish", onClick: () => navigate('/games') }}
            secondary={{ label: 'Bosqichlar', onClick: toMenu }} />
        ) : (
          <>
            <Panel className={paid ? 'px-4 py-2' : 'p-4'}>
              <ul className={`space-y-1.5 ${paid ? 'hidden' : ''}`}>
                {order.lines.map(l => (
                  <li key={l.product} className="flex items-baseline justify-between gap-3 text-base">
                    <span className="font-semibold">{productById(l.product).name}{l.qty > 1 && <span className="font-normal text-muted"> × {l.qty}</span>}</span>
                    <span className="tabular-nums">{som(l.price)}{l.qty > 1 && <span className="text-muted"> dan</span>}</span>
                  </li>
                ))}
              </ul>
              <div className={`flex items-baseline justify-between gap-3 font-display text-lg font-semibold ${paid ? '' : 'mt-2 border-t-2 border-dashed border-line pt-2'}`}>
                <span>Jami</span><span className="tabular-nums">{totalKnown ? `${som(order.total)} so'm` : '?'}</span>
              </div>
              {paid && (
                <div className="flex items-baseline justify-between gap-3 text-base">
                  <span className="font-semibold">Mijoz berdi</span><span className="font-semibold tabular-nums">{som(order.paid)} so'm</span>
                </div>
              )}
              {paid && helper && <p className="mt-1 rounded-xl bg-paper px-3 py-1 text-center sm:mt-2 sm:py-2 font-display text-lg font-semibold tabular-nums">{som(order.paid)} − {som(order.total)} = ?</p>}
            </Panel>

            {step === 'total' && (
              <div className="mt-4 grid w-full grid-cols-2 gap-2.5" role="group" aria-label="Jami summa">
                {order.options.map(n => {
                  const bad = wrong.includes(n);
                  return (
                    <button key={n} type="button" disabled={bad} onClick={() => pickTotal(n)}
                      className="min-h-14 cursor-pointer rounded-2xl border-2 border-line bg-white px-2 font-display text-xl font-semibold tabular-nums transition-[transform,box-shadow] duration-75 enabled:hover:bg-paper enabled:active:translate-y-[4px] enabled:active:!shadow-none disabled:cursor-default focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                      style={bad ? { borderColor: '#C8312B', backgroundColor: '#FCEBEA', color: '#8F1F1A', textDecoration: 'line-through' } : { boxShadow: '0 4px 0 #D5DCE6' }}>{som(n)}</button>
                  );
                })}
              </div>
            )}
            {paid && <ChangeTray key={`${game.id}-${index}`} drawer={drawerFor(order, game.level)} disabled={step !== 'change'} onGive={giveChange} />}
          </>
        )}
      </main>
    </div>
  );
}
