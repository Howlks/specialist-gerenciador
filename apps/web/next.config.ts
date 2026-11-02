import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { NextConfig } from 'next'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

const config: NextConfig = {
  output: 'export',
  trailingSlash: false,
  images: { unoptimized: true },
  turbopack: { root: raiz },
  outputFileTracingRoot: raiz,
  transpilePackages: ['@specialist-agent/core', '@specialist-agent/sync', '@specialist-agent/brand'],
  experimental: { globalNotFound: true },
  agentRules: false,
}

export default config
