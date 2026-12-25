import { defineConfig } from 'vitest/config'

// The tests read the Portuguese texts; lang.test.ts and english.test.ts ask for the language they need.
export default defineConfig({
  test: { name: 'specialist-agent', env: { SA_LANG: 'pt', TZ: 'America/Sao_Paulo' }, globalSetup: ['../core/test/no-real-ai.ts'] },
})
