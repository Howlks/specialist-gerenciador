// The agent package is the npm .tgz (folder "package/"). Here it is checked and extracted, without depending on the system tar.
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, normalize, sep } from 'node:path'
import { gunzipSync } from 'node:zlib'

/**
 * Accepted address to download the agent: only the Releases of this repository, over https.
 * This repository is Howlks/specialist-gerenciador. The old name HerbertJulio/specialist-agent redirects here
 * and stays accepted for the owner transition (see "Owner transition" in docs/PUBLISHING.md).
 * Howlks/specialist-agent is a different repository and is never accepted.
 * The same rule is copied in apps/web/src/lib/config.ts, scripts/feed-app.mjs and both installers
 * (apps/web/public/instalar.ps1 and instalar.sh); apps/web/test/package-url-allowlist.test.ts keeps them equal.
 * The whole raw string is matched, not a parsed URL, so query, user info, port and host case are refused.
 * The tag must be vX.Y.Z and the file name starts with a letter or digit and only has letters, digits, `.`, `_` and `-`:
 * fetch and Invoke-WebRequest turn `\` into `/`, decode `%2e` and resolve dot segments, so a looser segment
 * (`..\..\Howlks\specialist-agent\...`) would download from another repository.
 */
export function urlDoPacote(url: unknown): url is string {
  return typeof url === 'string' && /^https:\/\/github\.com\/(?:Howlks\/specialist-gerenciador|HerbertJulio\/specialist-agent)\/releases\/download\/v[0-9]+\.[0-9]+\.[0-9]+\/[A-Za-z0-9][A-Za-z0-9._-]*\.tgz$/.test(url)
}

export const sha256 = (dados: Uint8Array) => createHash('sha256').update(dados).digest('hex')
export const sha256Valido = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s)

const texto = (b: Buffer, ini: number, fim: number) => {
  const pedaco = b.subarray(ini, fim)
  const zero = pedaco.indexOf(0)
  return pedaco.subarray(0, zero < 0 ? pedaco.length : zero).toString('utf8')
}
const octal = (b: Buffer, ini: number, fim: number) => parseInt(texto(b, ini, fim).trim() || '0', 8)

/** Safe path inside the destination: nothing absolute, no "..". */
export function caminhoSeguro(nome: string): string | null {
  const limpo = nome.replace(/\\/g, '/')
  if (!limpo || isAbsolute(limpo) || /^[A-Za-z]:/.test(limpo)) return null
  const partes = limpo.split('/').filter((p) => p && p !== '.')
  if (partes.some((p) => p === '..')) return null
  return partes.join(sep)
}

/** Extracts a .tgz (npm format: regular files and folders, with pax or GNU headers for long names). */
export function extrairTgz(tgz: Uint8Array, destino: string): string[] {
  const tar = gunzipSync(tgz)
  const gravados: string[] = []
  let pos = 0
  let nomeLongo: string | null = null
  while (pos + 512 <= tar.length) {
    const cab = tar.subarray(pos, pos + 512)
    if (cab.every((b) => b === 0)) break
    const tamanho = octal(cab, 124, 136)
    const tipo = String.fromCharCode(cab[156] || 48)
    const prefixo = texto(cab, 345, 500)
    let nome = nomeLongo || (prefixo ? prefixo + '/' : '') + texto(cab, 0, 100)
    nomeLongo = null
    const corpo = tar.subarray(pos + 512, pos + 512 + tamanho)
    pos += 512 + Math.ceil(tamanho / 512) * 512
    if (tipo === 'x' || tipo === 'L') {
      const longo = tipo === 'L' ? corpo.toString('utf8').replace(/\0+$/, '') : /(?:^|\n)\d+ path=([^\n]*)\n/.exec(corpo.toString('utf8'))?.[1]
      if (longo) nomeLongo = longo
      continue
    }
    if (tipo === 'g') continue
    const rel = caminhoSeguro(nome)
    if (!rel) throw new Error(`caminho estranho no pacote: ${nome}`)
    const alvo = normalize(join(destino, rel))
    if (tipo === '5') {
      mkdirSync(alvo, { recursive: true })
      continue
    }
    if (tipo !== '0' && tipo !== '\0' && tipo !== '7') throw new Error(`tipo de arquivo não aceito no pacote: ${nome}`)
    mkdirSync(dirname(alvo), { recursive: true })
    writeFileSync(alvo, corpo)
    gravados.push(rel)
    nome = ''
  }
  return gravados
}
