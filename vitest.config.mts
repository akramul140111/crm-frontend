import { defineConfig } from 'vitest/config'

// Vite 8 compiles JSX with Oxc and reads the `@/` alias from tsconfig.json,
// so @vitejs/plugin-react and vite-tsconfig-paths aren't needed.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./vitest.setup.ts'],
    // Page tests drive dialogs and selects with userEvent; a few take over 5 seconds when the whole suite runs at once.
    testTimeout: 20_000,
  },
})
