import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { name: '@specialist-agent/core', globalSetup: ['test/no-real-ai.ts'] },
})
