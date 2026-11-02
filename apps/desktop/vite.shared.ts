// Pedaços de configuração usados pelo build do app, pela demonstração no navegador e pelos testes.
import type { Plugin } from 'vite'

// A janela só carrega o que veio com o app. A foto da conta Google é a única imagem de fora.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://*.googleusercontent.com",
  "font-src 'self'",
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

/** Põe a política de segurança no index.html só no build (o servidor de desenvolvimento injeta scripts). */
export function cspPlugin(): Plugin {
  return {
    name: 'sa-csp',
    apply: 'build',
    transformIndexHtml: (html) => html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${CSP}">`),
  }
}
