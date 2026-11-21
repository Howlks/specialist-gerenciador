// Política de conteúdo do site, numa meta tag (o GitHub Pages não deixa mandar cabeçalhos).
// Ela limita o que pode abrir dentro de um frame: o player oficial dos vídeos de criadores (só depois do clique),
// o login do Google e os comentários do giscus. Plugins (object) e a troca do endereço base ficam fechados.
import { ORIGENS_PLAYER } from '@specialist-agent/core/midia'

export const FRAMES_PERMITIDOS = [...ORIGENS_PLAYER, 'https://accounts.google.com', 'https://giscus.app'] as const

export const CSP_SITE = [`frame-src ${FRAMES_PERMITIDOS.join(' ')}`, "object-src 'none'", "base-uri 'self'"].join('; ')
