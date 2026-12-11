import { defineConfig } from '@playwright/test';

/**
 * Brauzer testlari: kirish imkoniyati (axe), klaviatura va vizual regressiya.
 * Sayt `vite preview` orqali build qilingan holda tekshiriladi; API so'rovlari e2e/fixtures.ts da soxtalashtiriladi.
 * Lokal: PW_CHANNEL=chrome (o'rnatilgan Chrome), CI: Playwright Chromium.
 */
const channel = process.env.PW_CHANNEL || undefined;

export default defineConfig({
  testDir: 'e2e',
  // Qo'lda ko'rib chiqish skriptlari CI da ishlamaydi
  testIgnore: process.env.REVIEW ? [] : ['**/review/**'],
  timeout: 45_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  expect: {
    // Shrift silliqlash farqlari uchun kichik bardosh
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled', caret: 'hide' },
  },
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  use: {
    baseURL: 'http://localhost:4173',
    reducedMotion: 'reduce',
    locale: 'uz-UZ',
    timezoneId: 'Asia/Tashkent',
    channel,
  },
  projects: [
    { name: 'mobile', use: { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
