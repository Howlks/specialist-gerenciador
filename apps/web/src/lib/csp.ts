// Site content policy, in a meta tag (GitHub Pages does not allow sending headers).
// It limits what can open inside a frame: the official player of creator videos (only after the click),
// Google sign-in, the Google Picker (docs.google.com, site/drive-share.md R8) and giscus comments.
// Plugins (object) and changing the base address stay closed.
// Images are not limited here: the video thumbnails come from i.ytimg.com (THUMBNAIL_ORIGIN), with no referrer.
import { PLAYER_ORIGINS } from '@specialist-agent/core/media'

const ALLOWED_FRAMES = [...PLAYER_ORIGINS, 'https://accounts.google.com', 'https://docs.google.com', 'https://giscus.app'] as const

export const CSP_SITE = [`frame-src ${ALLOWED_FRAMES.join(' ')}`, "object-src 'none'", "base-uri 'self'"].join('; ')
