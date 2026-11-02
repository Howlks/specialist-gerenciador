// Valores que o build põe no código (electron.vite.config.ts) e arquivos importados como texto.
declare const __SA_GOOGLE_CLIENT_ID__: string
declare const __SA_GOOGLE_SECRET__: string
declare const __SA_FEED__: import('../shared/types').Feed | null

declare module '*?raw' {
  const text: string
  export default text
}
declare module '*?asset' {
  const path: string
  export default path
}
