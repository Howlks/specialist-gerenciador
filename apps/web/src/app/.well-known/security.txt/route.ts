// Contact for anyone who finds a security problem, in the standard format (RFC 9116).
import { RAW_CONFIG } from '@/lib/data.server'
import type { LegalConfig } from '@/features/legal/common'
import { buildSecurityTxt } from '@/features/legal/security-txt'
import { response } from '@/features/files/public-files'

export const dynamic = 'force-static'

export function GET() {
  return response(buildSecurityTxt({ cfg: RAW_CONFIG as LegalConfig }), 'text/plain; charset=utf-8')
}
