// ─── O'yinlar uchun ovoz dvigateli (Web Audio API) ────────────────────────────
// Tashqi fayl yo'q — barcha ovozlar brauzerda sintez qilinadi.
//
// Sifat uchun:
//  • har bir nota yumshoq "attack" bilan boshlanadi — klik/chirsillash yo'q;
//  • barcha ovozlar bitta master shinadan o'tadi: ovoz balandligi → limiter (kompressor) →
//    karnay, shuning uchun bir vaqtda chalingan ovozlar yig'ilib xirillamaydi;
//  • qo'ng'iroqsimon ovozlarga yengil reverb (xona aks-sadosi) qo'shiladi;
//  • mute/volume darhol ta'sir qiladi (chalinayotgan ovoz ham);
//  • iOS/Safari: audio birinchi bosish/teginishda "ochiladi"; fon tabida to'xtatiladi.

type Wave = OscillatorType;

interface ToneOptions {
  freq: number;
  /** boshlanish vaqti, soniya (ctx.currentTime ga nisbatan kechikish) */
  at?: number;
  /** davomiyligi (attack + sustain), soniya */
  dur?: number;
  type?: Wave;
  gain?: number;
  attack?: number;
  release?: number;
  /** oxirgi chastota (glissando) */
  toFreq?: number;
  detune?: number;
  /** past chastotali filtr (Hz) — yumshoqroq tembr uchun */
  lowpass?: number;
  /** reverb ga yuboriladigan ulush (0–1) */
  reverb?: number;
}

const STORAGE_MUTED = 'maktab_game_muted';
const STORAGE_VOLUME = 'maktab_game_volume';
const NOTE = {
  C4: 261.63, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77,
  C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98,
};
/** Combo uchun pentatonik gamma — har qanday ketma-ketlikda yoqimli eshitiladi */
const PENTATONIC = [NOTE.C5, NOTE.D5, NOTE.E5, NOTE.G5, NOTE.A5, NOTE.C6, NOTE.D6, NOTE.E6, NOTE.G6];

/**
 * Haqiqiy yozib olingan ovozlar (Kenney "Interface Sounds", CC0 — public/sounds/LICENSE-kenney-interface-sounds.txt).
 * Har hodisa uchun bir nechta variant — tasodifiy almashadi, ovoz "mashina"dek takrorlanmaydi.
 * target — faol qismning maqsadli RMS darajasi: fayllar yuklanganda o'lchanib, shu darajaga keltiriladi
 * (manba fayllar ~0.9 gacha normallashtirilgan, aks holda sintez qilingan ovozlardan ancha baland chiqardi).
 */
const SAMPLE_BANK = {
  correct: { files: ['correct-1', 'correct-2'], target: 0.09 },
  wrong: { files: ['wrong-1', 'wrong-2'], target: 0.032 },
  combo: { files: ['combo-1', 'combo-2'], target: 0.07 },
  tick: { files: ['tick-1', 'tick-2'], target: 0.06 },
  key: { files: ['key-1', 'key-2'], target: 0.04 },
  flip: { files: ['flip-1', 'flip-2', 'flip-3'], target: 0.035 },
  move: { files: ['move-1', 'move-2'], target: 0.07 },
  start: { files: ['start-1'], target: 0.04 },
} as const;
type SampleEvent = keyof typeof SAMPLE_BANK;
const SAMPLE_BASE = '/sounds/ui/';

/** Faqat eshitiladigan qismning RMS i (jimlik hisobga olinmaydi) — idrok etiladigan balandlikka yaqin */
function activeRms(buffer: AudioBuffer): number {
  const d = buffer.getChannelData(0);
  let sum = 0;
  let n = 0;
  for (let i = 0; i < d.length; i++) {
    if (Math.abs(d[i]) > 1e-3) { sum += d[i] * d[i]; n++; }
  }
  return n ? Math.sqrt(sum / n) : 0;
}

class GameSoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private muted = false;
  private volume = 0.8;
  private lastPlayed: Record<string, number> = {};
  /** Yuklangan yozuvlar: hodisa → [{ buffer, gain }] */
  private samples: Partial<Record<SampleEvent, { buffer: AudioBuffer; gain: number }[]>> = {};
  private samplesRequested = false;

  constructor() {
    if (typeof window === 'undefined') return;
    try {
      this.muted = localStorage.getItem(STORAGE_MUTED) === 'true';
      const v = Number(localStorage.getItem(STORAGE_VOLUME));
      if (Number.isFinite(v) && v >= 0 && v <= 1 && localStorage.getItem(STORAGE_VOLUME) !== null) this.volume = v;
    } catch { /* localStorage yopiq */ }

    // iOS/Safari va Chrome avtoplay siyosati: audio faqat foydalanuvchi harakatidan keyin ochiladi
    const unlock = () => { this.ensureContext(); };
    ['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, unlock, { passive: true }));

    // Fon tabida to'xtatamiz (batareya va tasodifiy ovozlar)
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend().catch(() => {});
      else if (!this.muted) void this.ctx.resume().catch(() => {});
    });
  }

  // ─── Infratuzilma ──────────────────────────────────────────────────────────

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      const ctx = new Ctx();

      // Master: ovoz balandligi → limiter → karnay
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.2;
      master.connect(limiter);
      limiter.connect(ctx.destination);

      // Yengil reverb: sintez qilingan impuls (eksponensial so'nuvchi shovqin)
      const convolver = ctx.createConvolver();
      convolver.buffer = this.makeImpulse(ctx, 1.4, 3.2);
      const send = ctx.createGain();
      send.gain.value = 0.9;
      const wet = ctx.createGain();
      wet.gain.value = 0.22;
      send.connect(convolver);
      convolver.connect(wet);
      wet.connect(master);

      this.ctx = ctx;
      this.master = master;
      this.reverbSend = send;
      void this.loadSamples(ctx);
    }
    if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  /**
   * Yozuvlarni fonda yuklaydi (jami ~180 KB). Yuklanguncha yoki brauzer formatni ochmasa
   * (masalan eski Safari OGG ni qo'llamasligi mumkin) — o'sha hodisa uchun sintez ishlatiladi.
   */
  private async loadSamples(ctx: AudioContext) {
    if (this.samplesRequested) return;
    this.samplesRequested = true;
    await Promise.all((Object.keys(SAMPLE_BANK) as SampleEvent[]).map(async event => {
      const { files, target } = SAMPLE_BANK[event];
      const loaded = await Promise.all(files.map(async name => {
        try {
          const res = await fetch(`${SAMPLE_BASE}${name}.ogg`);
          if (!res.ok) return null;
          const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
          return { buffer, gain: target / Math.max(activeRms(buffer), 1e-3) };
        } catch {
          return null;
        }
      }));
      const ok = loaded.filter((x): x is { buffer: AudioBuffer; gain: number } => x !== null);
      if (ok.length) this.samples[event] = ok;
    }));
  }

  /** Yozuvni chaladi (bo'lsa): tasodifiy variant, ±3% tezlik/balandlik farqi — tabiiyroq eshitiladi */
  private sample(ctx: AudioContext, event: SampleEvent, o: { rate?: number; gain?: number; at?: number; reverb?: number } = {}): boolean {
    const list = this.samples[event];
    if (!list?.length || !this.master) return false;
    const pick = list[Math.floor(Math.random() * list.length)];
    const t0 = ctx.currentTime + 0.003 + (o.at ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = pick.buffer;
    src.playbackRate.value = (o.rate ?? 1) * (0.97 + Math.random() * 0.06);
    const amp = ctx.createGain();
    amp.gain.value = pick.gain * (o.gain ?? 1) * (0.94 + Math.random() * 0.12);
    src.connect(amp);
    amp.connect(this.master);
    if (o.reverb && this.reverbSend) {
      const send = ctx.createGain();
      send.gain.value = o.reverb;
      amp.connect(send);
      send.connect(this.reverbSend);
    }
    src.start(t0);
    return true;
  }

  private makeImpulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  /** Ovoz chalish mumkinmi; bir xil ovozni juda tez-tez (masalan ikki marta chaqirilganda) takrorlamaydi */
  private ready(key: string, minGapMs = 35): AudioContext | null {
    if (this.muted) return null;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return null;
    const now = performance.now();
    if (now - (this.lastPlayed[key] || 0) < minGapMs) return null;
    this.lastPlayed[key] = now;
    return ctx;
  }

  /** Bitta nota: yumshoq attack, eksponensial release — klik yo'q */
  private tone(ctx: AudioContext, o: ToneOptions) {
    const t0 = ctx.currentTime + 0.005 + (o.at ?? 0);
    const attack = o.attack ?? 0.008;
    const dur = Math.max(o.dur ?? 0.15, attack + 0.01);
    const release = o.release ?? 0.12;
    const peak = o.gain ?? 0.2;

    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.freq, t0);
    if (o.toFreq) osc.frequency.exponentialRampToValueAtTime(o.toFreq, t0 + dur);
    if (o.detune) osc.detune.setValueAtTime(o.detune, t0);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    amp.gain.setValueAtTime(peak, t0 + dur - 0.001);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + release);

    let node: AudioNode = osc;
    if (o.lowpass) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(o.lowpass, t0);
      lp.Q.value = 0.7;
      node.connect(lp);
      node = lp;
    }
    node.connect(amp);
    amp.connect(this.master!);
    if (o.reverb && this.reverbSend) {
      const send = ctx.createGain();
      send.gain.value = o.reverb;
      amp.connect(send);
      send.connect(this.reverbSend);
    }
    osc.start(t0);
    osc.stop(t0 + dur + release + 0.05);
  }

  /** Qo'ng'iroqsimon nota: asosiy ton + oktava va kvinta obertonlari */
  private bell(ctx: AudioContext, freq: number, at: number, gain: number, decay = 0.35) {
    this.tone(ctx, { freq, at, dur: 0.02, release: decay, gain, type: 'sine', reverb: 0.5 });
    this.tone(ctx, { freq: freq * 2, at, dur: 0.01, release: decay * 0.6, gain: gain * 0.35, type: 'sine', reverb: 0.4 });
    this.tone(ctx, { freq: freq * 3, at, dur: 0.01, release: decay * 0.35, gain: gain * 0.12, type: 'sine' });
  }

  /** Qisqa shovqin (zarba, varaq shitirlashi) */
  private noise(ctx: AudioContext, o: { at?: number; dur: number; gain: number; from: number; to?: number; q?: number }) {
    const t0 = ctx.currentTime + 0.005 + (o.at ?? 0);
    const len = Math.max(1, Math.floor(ctx.sampleRate * (o.dur + 0.05)));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = o.q ?? 1.2;
    bp.frequency.setValueAtTime(o.from, t0);
    if (o.to) bp.frequency.exponentialRampToValueAtTime(o.to, t0 + o.dur);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(o.gain, t0 + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    src.connect(bp);
    bp.connect(amp);
    amp.connect(this.master!);
    src.start(t0);
    src.stop(t0 + o.dur + 0.05);
  }

  // ─── Sozlamalar ────────────────────────────────────────────────────────────

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    try { localStorage.setItem(STORAGE_MUTED, String(muted)); } catch { /* yopiq */ }
    if (this.ctx && this.master) {
      // Darhol, lekin silliq (klik bo'lmasin) — chalinayotgan ovoz ham o'chadi
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(muted ? 0 : this.volume, t, 0.015);
      if (!muted) void this.ctx.resume().catch(() => {});
    }
  }

  public getMuted(): boolean {
    return this.muted;
  }

  /** Ovoz balandligi 0–1 (saqlanadi) */
  public setVolume(volume: number) {
    this.volume = Math.min(1, Math.max(0, volume));
    try { localStorage.setItem(STORAGE_VOLUME, String(this.volume)); } catch { /* yopiq */ }
    if (this.ctx && this.master && !this.muted) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  // ─── Ovozlar ───────────────────────────────────────────────────────────────

  /** To'g'ri javob: yorqin ikki notali qo'ng'iroq (A5 → E6) */
  public playCorrect() {
    const ctx = this.ready('correct');
    if (!ctx) return;
    // Yozib olingan ovoz bo'lsa — o'sha; bo'lmasa quyidagi sintez
    if (this.sample(ctx, 'correct', { reverb: 0.25 })) return;
    this.bell(ctx, NOTE.A5, 0, 0.2, 0.3);
    this.bell(ctx, NOTE.E6, 0.085, 0.2, 0.45);
  }

  /** Noto'g'ri javob: yumshoq, past "bump" — qo'pol buzzer emas */
  public playWrong() {
    const ctx = this.ready('wrong');
    if (!ctx) return;
    // Yozib olingan ovoz bo'lsa — o'sha; bo'lmasa quyidagi sintez
    if (this.sample(ctx, 'wrong')) return;
    this.tone(ctx, { freq: 196, toFreq: 138, dur: 0.16, release: 0.12, gain: 0.072, type: 'square', lowpass: 700 });
    this.tone(ctx, { freq: 196, toFreq: 138, dur: 0.16, release: 0.12, gain: 0.06, type: 'triangle', detune: -14 });
    this.tone(ctx, { freq: 98, toFreq: 70, dur: 0.12, release: 0.1, gain: 0.068, type: 'sine' });
  }

  /** Combo: har seriyada balandroq ko'tariluvchi uchta tez nota (pentatonika) */
  public playCombo(comboLevel: number) {
    const ctx = this.ready('combo');
    if (!ctx) return;
    // Yozib olingan ovoz bo'lsa — o'sha; bo'lmasa quyidagi sintez
    if (this.sample(ctx, 'combo', { rate: 1 + Math.min(Math.max(comboLevel - 2, 0), 8) * 0.035, reverb: 0.3 })) return;
    const start = Math.min(Math.max(comboLevel - 2, 0), PENTATONIC.length - 3);
    for (let i = 0; i < 3; i++) this.bell(ctx, PENTATONIC[start + i], i * 0.055, 0.16, 0.22);
    this.noise(ctx, { at: 0.12, dur: 0.18, gain: 0.03, from: 7000, to: 11000, q: 0.8 }); // uchqun
  }

  /** Taymer: yog'och tiqillashi. urgent=true — oxirgi soniyalar uchun balandroq */
  public playTick(urgent = false) {
    const ctx = this.ready('tick', 80);
    if (!ctx) return;
    // Yozib olingan ovoz bo'lsa — o'sha; bo'lmasa quyidagi sintez
    if (this.sample(ctx, 'tick', { rate: urgent ? 1.25 : 1, gain: urgent ? 1.6 : 1 })) return;
    this.tone(ctx, { freq: urgent ? 1400 : 1100, dur: 0.008, release: 0.045, gain: urgent ? 0.24 : 0.16, type: 'sine' });
    this.noise(ctx, { dur: 0.02, gain: urgent ? 0.1 : 0.07, from: 3000, q: 2 });
  }

  /** Klaviatura/harf tugmasi: qisqa, yumshoq bosish */
  public playKey() {
    const ctx = this.ready('key', 25);
    if (!ctx) return;
    // Yozib olingan ovoz bo'lsa — o'sha; bo'lmasa quyidagi sintez
    if (this.sample(ctx, 'key')) return;
    this.tone(ctx, { freq: 640, toFreq: 560, dur: 0.012, release: 0.04, gain: 0.12, type: 'triangle' });
    this.noise(ctx, { dur: 0.018, gain: 0.03, from: 2500, q: 1.5 });
  }

  /** Karta aylanishi: qog'oz shitirlashi */
  public playFlip() {
    const ctx = this.ready('flip', 40);
    if (!ctx) return;
    // Yozib olingan ovoz bo'lsa — o'sha; bo'lmasa quyidagi sintez
    if (this.sample(ctx, 'flip')) return;
    this.noise(ctx, { dur: 0.09, gain: 0.25, from: 1200, to: 4200, q: 0.9 });
    this.tone(ctx, { freq: 420, toFreq: 520, dur: 0.03, release: 0.04, gain: 0.07, type: 'sine' });
  }

  /** Shashka/dona yurishi: yog'och taxtaga qo'yilgan dona */
  public playMove() {
    const ctx = this.ready('move', 40);
    if (!ctx) return;
    // Yozib olingan ovoz bo'lsa — o'sha; bo'lmasa quyidagi sintez
    if (this.sample(ctx, 'move')) return;
    this.tone(ctx, { freq: 220, toFreq: 180, dur: 0.02, release: 0.08, gain: 0.18, type: 'sine' });
    this.noise(ctx, { dur: 0.05, gain: 0.07, from: 1800, q: 3 });
  }

  /** G'alaba: arpejio + uzun major akkord, reverb bilan */
  public playVictory() {
    const ctx = this.ready('victory', 400);
    if (!ctx) return;
    [NOTE.C5, NOTE.E5, NOTE.G5].forEach((f, i) => this.bell(ctx, f, i * 0.1, 0.17, 0.25));
    const chordAt = 0.32;
    [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].forEach((f, i) => {
      this.tone(ctx, { freq: f, at: chordAt, dur: 0.55, release: 0.7, gain: 0.07, type: 'triangle', reverb: 0.6, detune: i % 2 ? 4 : -4 });
      this.tone(ctx, { freq: f * 2, at: chordAt, dur: 0.4, release: 0.5, gain: 0.025, type: 'sine', reverb: 0.5 });
    });
    this.bell(ctx, NOTE.C6 * 2, chordAt + 0.02, 0.06, 0.9);
  }

  /** O'yin tugadi (yutqazish): pastga tushuvchi yumshoq minor motiv */
  public playGameOver() {
    const ctx = this.ready('gameover', 400);
    if (!ctx) return;
    [NOTE.G4, NOTE.F4, NOTE.E4].forEach((f, i) =>
      this.tone(ctx, { freq: f, at: i * 0.2, dur: 0.16, release: 0.18, gain: 0.1, type: 'triangle', lowpass: 1800, reverb: 0.35 }));
    this.tone(ctx, { freq: NOTE.C4, toFreq: NOTE.C4 * 0.97, at: 0.62, dur: 0.45, release: 0.5, gain: 0.1, type: 'triangle', lowpass: 1400, reverb: 0.45 });
  }

  /** Muhim tugma (o'yinni boshlash va h.k.) */
  public playStart() {
    const ctx = this.ready('start', 200);
    if (!ctx) return;
    // Yozib olingan ovoz bo'lsa — o'sha; bo'lmasa quyidagi sintez
    if (this.sample(ctx, 'start', { reverb: 0.2 })) return;
    this.bell(ctx, NOTE.G5, 0, 0.14, 0.2);
    this.bell(ctx, NOTE.C6, 0.07, 0.16, 0.35);
  }
}

export const gameSound = new GameSoundEngine();
