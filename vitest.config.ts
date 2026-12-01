import { defineConfig } from 'vitest/config'

// Each package and app is a project with its own vitest.config.ts (or the default, in Node).
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/*'],
    passWithNoTests: true,
  },
})
