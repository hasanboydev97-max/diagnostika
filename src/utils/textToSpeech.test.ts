import { describe, it, expect } from 'vitest';
import { pickVoice, splitForSpeech } from './textToSpeech';

const v = (name: string, lang: string, localService = false) => ({ name, lang, localService, default: false, voiceURI: name }) as SpeechSynthesisVoice;

describe('pickVoice', () => {
  const voices = [
    v('Microsoft Pavel', 'ru-RU', true),
    v('Microsoft Tolga', 'tr-TR', true),
    v('Microsoft David', 'en-US', true),
    v('Google UK English Female', 'en-GB'),
    v('Microsoft Aria Online (Natural)', 'en-US'),
  ];

  it("o'zbek ovozi bo'lmasa rus emas, turk ovozini tanlaydi", () => {
    expect(pickVoice(voices, 'uz-UZ')?.name).toBe('Microsoft Tolga');
  });

  it("o'zbek ovozi bo'lsa — o'shani", () => {
    expect(pickVoice([...voices, v('Madina', 'uz-UZ')], 'uz-UZ')?.name).toBe('Madina');
  });

  it("inglizcha uchun aniq mintaqali eng sifatli (Natural) ovozni tanlaydi", () => {
    expect(pickVoice(voices, 'en-US')?.name).toBe('Microsoft Aria Online (Natural)');
  });

  it("mos ovoz bo'lmasa null", () => {
    expect(pickVoice([v('Microsoft Pavel', 'ru-RU')], 'en-US')).toBeNull();
  });
});

describe('splitForSpeech', () => {
  it("qisqa matnni bo'lmaydi", () => {
    expect(splitForSpeech("1-savol. O'zbekiston poytaxti qaysi?")).toEqual(["1-savol. O'zbekiston poytaxti qaysi?"]);
  });

  it("uzun matnni 180 belgidan oshmaydigan bo'laklarga, so'zlarni kesmasdan bo'ladi", () => {
    const long = Array.from({ length: 12 }, (_, i) => `Bu ${i + 1}-gap bo'lib, unda bir nechta so'z bor.`).join(' ');
    const parts = splitForSpeech(long);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every(p => p.length <= 180)).toBe(true);
    expect(parts.join(' ').replace(/\s+/g, ' ')).toBe(long);
  });

  it("nuqtasiz juda uzun gapni ham bo'ladi", () => {
    const words = Array.from({ length: 80 }, (_, i) => `soz${i}`).join(' ');
    const parts = splitForSpeech(words);
    expect(parts.every(p => p.length <= 180)).toBe(true);
    expect(parts.join(' ')).toBe(words);
  });
});
