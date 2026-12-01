// Site content policy, in a meta tag (GitHub Pages does not allow sending headers).
// It limits what can open inside a frame: the official player of creator videos (only after the click),
// Google sign-in and giscus comments. Plugins (object) and changing the base address stay closed.
import { ORIGENS_PLAYER } from '@specialist-agent/core/midia'

const FRAMES_PERMITIDOS = [...ORIGENS_PLAYER, 'https://accounts.google.com', 'https://giscus.app'] as const

export const CSP_SITE = [`frame-src ${FRAMES_PERMITIDOS.join(' ')}`, "object-src 'none'", "base-uri 'self'"].join('; ')
