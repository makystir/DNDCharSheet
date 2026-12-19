/// <reference types="vitest" />
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { swPrecachePlugin } from './src/build/vite-plugin-sw-precache.ts'
import { computeMaxWorkers } from './scripts/vitest-workers.ts'

// https://vite.dev/config/
export default defineConfig({
  base: '/DNDCharSheet/',
  plugins: [
    react(),
    swPrecachePlugin({
      swSrc: 'src/sw.ts',
      swDest: 'sw.js',
      include: [/\.html$/, /\.css$/, /\.js$/, /\.woff2?$/, /\.json$/, /\.svg$/, /\.png$/],
      exclude: [/\.map$/, /sw\.js$/],
    }),
  ],
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            return 'vendor';
          }
          if (id.includes('src/data/')) {
            const file = id.split('src/data/')[1]?.split('.')[0];
            if (['species', 'classes', 'spells', 'equipment', 'feats'].includes(file)) {
              return `data-${file}`;
            }
          }
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
    // Windows only: keeps the workers off the E-cores (EcoQoS). See scripts/vitest-global-setup.ts.
    globalSetup: ['./scripts/vitest-global-setup.ts'],
    // Several suites are fast-check property tests that render the full sheet
    // many times per case; under jsdom and parallel load these can legitimately
    // exceed the 5s default. 15s leaves headroom while still catching a hang.
    testTimeout: 15000,
    // maxWorkers = min(threads - 1, RAM-based budget); VITEST_MAX_WORKERS overrides it.
    // On the 20-thread, 32 GB desktop this is 19, the fastest measured (cap 12 = 63.7 to
    // 66.6 s, cap 16 = 60 to 73 s, 19 = 57.6 s). See scripts/vitest-workers.ts.
    maxWorkers: computeMaxWorkers(),
    // Global cleanup: every test starts with the mocks and stubbed globals
    // (vi.spyOn, vi.stubGlobal, vi.stubEnv) restored.
    restoreMocks: true,
    unstubGlobals: true,
    unstubEnvs: true,
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json-summary', 'lcov'],
    },
    projects: [
      {
        // Pure logic, data and storage tests do not need a DOM: node starts far
        // faster than jsdom (about 1.6 s per file) and these files do not share
        // state, so the worker is reused (isolate: false). Files in these
        // folders that need a DOM opt in with // @vitest-environment jsdom.
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          isolate: false,
          include: [
            'src/logic/**/*.test.{ts,tsx}',
            'src/data/**/*.test.{ts,tsx}',
            'src/storage/**/*.test.{ts,tsx}',
            'src/styles/**/*.test.{ts,tsx}',
            'scripts/**/*.test.{ts,tsx}',
          ],
        },
      },
      {
        extends: true,
        test: {
          name: 'jsdom',
          environment: 'jsdom',
          include: ['src/**/*.test.{ts,tsx}'],
          exclude: [
            '**/node_modules/**',
            'src/logic/**',
            'src/data/**',
            'src/storage/**',
            'src/styles/**',
          ],
        },
      },
    ],
  },
})