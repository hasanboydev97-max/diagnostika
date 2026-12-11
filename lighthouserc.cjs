/**
 * Lighthouse CI: har bir o'zgarishda asosiy ommaviy sahifalar tekshiriladi.
 * Kirish imkoniyati 95 balldan past bo'lsa — CI to'xtaydi; qolganlari ogohlantirish.
 */
const BASE = 'http://localhost:4173';
module.exports = {
  ci: {
    collect: {
      startServerCommand: 'npx vite preview --port 4173 --strictPort',
      startServerReadyPattern: 'Local',
      url: ['/', '/login', '/teacher/login', '/live', '/games/join'].map(p => BASE + p),
      numberOfRuns: 1,
      settings: {
        preset: 'desktop',
        // Backend yo'q: tashqi so'rovlar xatosi «best practices» ga ta'sir qilmasin
        skipAudits: ['errors-in-console', 'uses-http2'],
        chromeFlags: '--no-sandbox --headless=new',
      },
    },
    assert: {
      assertions: {
        'categories:accessibility': ['error', { minScore: 0.95 }],
        'categories:best-practices': ['warn', { minScore: 0.9 }],
        'categories:seo': ['warn', { minScore: 0.9 }],
        'categories:performance': ['warn', { minScore: 0.6 }],
      },
    },
    upload: { target: 'filesystem', outputDir: '.lighthouseci/report' },
  },
};
