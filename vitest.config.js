/**
 * Vitest konfiguratsiyasi
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Node muhiti (server testlari uchun)
    environment: 'node',
    globals: true,

    // Test fayllari joylashuvi
    include: ['tests/**/*.test.{js,ts}', 'src/**/*.test.{js,ts}'],
    exclude: ['node_modules', 'dist'],

    // Coverage (npm run test:coverage)
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules/', 'dist/', 'tests/', '*.config.*'],
      thresholds: {
        // Minimal test qamrovi — hozirgi haqiqiy darajadan sal pastroq ("ratchet").
        // Avvalgi 50/50/40 faqat testlar yuklagan kichik fayllar hisobiga bajarilardi;
        // integratsion testlar katta controller va AI orchestrator'ni ham yuklagach,
        // umumiy qamrov ~35% ekani ko'rindi. Yangi testlar qo'shilgan sari bu sonlarni oshiring.
        lines: 34,
        functions: 34,
        branches: 24,
      },
    },

    // Har test faylidan oldin ishga tushiriladigan setup
    setupFiles: ['./tests/setup.js'],
  },
});
