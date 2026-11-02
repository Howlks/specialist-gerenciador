import { defineConfig } from 'vitest/config'

// Cada pacote e app é um projeto com o próprio vitest.config.ts (ou o padrão, em Node).
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/*'],
    passWithNoTests: true,
  },
})
