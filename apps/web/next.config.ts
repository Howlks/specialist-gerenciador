import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { NextConfig } from 'next'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

const config: NextConfig = {
  output: 'export',
  trailingSlash: false,
  images: { unoptimized: true },
  turbopack: { root: root },
  outputFileTracingRoot: root,
  transpilePackages: ['@specialist-agent/core', '@specialist-agent/sync', '@specialist-agent/brand'],
  // cssChunking: the CSS that blocks the first paint. Measured per page (gzip): the default gives 5 or 6 files and 30 to 32 KB,
  // and splits differently after a small CSS edit; this cost gives 3 or 4 files and 27 to 29 KB. A lower cost gives more files.
  experimental: { globalNotFound: true, cssChunking: { type: 'graph', requestCost: 400_000 } },
  agentRules: false,
}

export default config
