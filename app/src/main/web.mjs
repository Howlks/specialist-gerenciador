// Levar skills para a web.
// O Claude.ai não tem API para outro app instalar, listar ou remover nada na conta da pessoa.
// Então o app gera o .zip de cada skill (a pasta com o SKILL.md), a pessoa envia uma vez em
// Personalizar > Skills, e a skill passa a valer no Claude.ai e no Claude Code na web.
// O app guarda a lista do que foi levado, para gerar de novo depois de uma atualização.
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, relative, sep } from 'node:path'
import zlib from 'node:zlib'
import { readJson, writeJson } from './files.mjs'

export const PASTA_WEB = 'Para a web'
const PULAR = new Set(['.git', 'node_modules', '__pycache__', '.DS_Store', '.venv', 'venv'])
const LIMITE = 30 * 1024 * 1024

// CRC-32 do zip. O Node novo já tem zlib.crc32; a tabela fica de reserva.
let TABELA = null
export function crc32(buf) {
  if (typeof zlib.crc32 === 'function') return zlib.crc32(buf) >>> 0
  if (!TABELA) {
    TABELA = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      TABELA[n] = c >>> 0
    }
  }
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = TABELA[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

// Zip simples (deflate ou guardado, o que ficar menor), com nomes em UTF-8.
export function zipFiles(files, agora = new Date()) {
  const hora = ((agora.getHours() & 31) << 11) | ((agora.getMinutes() & 63) << 5) | ((agora.getSeconds() / 2) & 31)
  const data = (((agora.getFullYear() - 1980) & 127) << 9) | (((agora.getMonth() + 1) & 15) << 5) | (agora.getDate() & 31)
  const locais = []
  const central = []
  let offset = 0
  for (const f of files) {
    const nome = Buffer.from(f.name, 'utf8')
    const raw = f.data
    const comp = zlib.deflateRawSync(raw)
    const usar = comp.length < raw.length
    const corpo = usar ? comp : raw
    const crc = crc32(raw)
    const lh = Buffer.alloc(30)
    lh.writeUInt32LE(0x04034b50, 0)
    lh.writeUInt16LE(20, 4)
    lh.writeUInt16LE(0x0800, 6)
    lh.writeUInt16LE(usar ? 8 : 0, 8)
    lh.writeUInt16LE(hora, 10)
    lh.writeUInt16LE(data, 12)
    lh.writeUInt32LE(crc, 14)
    lh.writeUInt32LE(corpo.length, 18)
    lh.writeUInt32LE(raw.length, 22)
    lh.writeUInt16LE(nome.length, 26)
    lh.writeUInt16LE(0, 28)
    locais.push(lh, nome, corpo)
    const ch = Buffer.alloc(46)
    ch.writeUInt32LE(0x02014b50, 0)
    ch.writeUInt16LE(20, 4)
    ch.writeUInt16LE(20, 6)
    ch.writeUInt16LE(0x0800, 8)
    ch.writeUInt16LE(usar ? 8 : 0, 10)
    ch.writeUInt16LE(hora, 12)
    ch.writeUInt16LE(data, 14)
    ch.writeUInt32LE(crc, 16)
    ch.writeUInt32LE(corpo.length, 20)
    ch.writeUInt32LE(raw.length, 24)
    ch.writeUInt16LE(nome.length, 28)
    ch.writeUInt32LE(offset, 42)
    central.push(ch, nome)
    offset += 30 + nome.length + corpo.length
  }
  const cd = Buffer.concat(central)
  const fim = Buffer.alloc(22)
  fim.writeUInt32LE(0x06054b50, 0)
  fim.writeUInt16LE(files.length, 8)
  fim.writeUInt16LE(files.length, 10)
  fim.writeUInt32LE(cd.length, 12)
  fim.writeUInt32LE(offset, 16)
  return Buffer.concat([...locais, cd, fim])
}

// Arquivos de uma pasta, sem .git, node_modules e atalhos.
function listar(dir) {
  const out = []
  const andar = (d) => {
    for (const n of readdirSync(d)) {
      if (PULAR.has(n)) continue
      const p = join(d, n)
      const st = lstatSync(p)
      if (st.isSymbolicLink()) continue
      if (st.isDirectory()) andar(p)
      else if (st.isFile()) out.push({ path: p, size: st.size })
    }
  }
  andar(dir)
  return out
}

export function createWeb(ctx, { now = () => new Date() } = {}) {
  const file = join(ctx.data, 'web.json')
  const load = () => readJson(file, { versao: 1, itens: {} }) || { versao: 1, itens: {} }
  const save = (db) => writeJson(file, db)

  // Pastas de skill de um item instalado: a skill solta ou as skills de dentro de um plugin.
  function skillDirs(entry) {
    if (!entry || !entry.path) return []
    if (entry.source === 'skill') return existsSync(join(entry.path, 'SKILL.md')) ? [entry.path] : []
    if (entry.source === 'plugin') {
      const nomes = entry.inventory?.skills || []
      return nomes.map((s) => join(entry.path, 'skills', s)).filter((d) => existsSync(join(d, 'SKILL.md')))
    }
    return []
  }

  function exportar(entry) {
    const dirs = skillDirs(entry)
    if (!dirs.length) return { ok: false, code: 'sem-skill' }
    const pasta = join(ctx.base, PASTA_WEB)
    mkdirSync(pasta, { recursive: true })
    const arquivos = []
    for (const d of dirs) {
      const nome = basename(d)
      const lista = listar(d)
      const total = lista.reduce((n, f) => n + f.size, 0)
      if (total > LIMITE) return { ok: false, code: 'grande', name: nome }
      const zip = zipFiles(
        lista.map((f) => ({ name: nome + '/' + relative(d, f.path).split(sep).join('/'), data: readFileSync(f.path) })),
        now(),
      )
      const alvo = join(pasta, nome + '.zip')
      writeFileSync(alvo, zip)
      arquivos.push({ name: nome, file: alvo, size: zip.length })
    }
    const db = load()
    db.itens[entry.key] = { key: entry.key, name: entry.name, itemId: entry.itemId || null, files: arquivos, at: now().toISOString() }
    save(db)
    return { ok: true, files: arquivos, folder: pasta }
  }

  const list = () => Object.values(load().itens).sort((a, b) => String(b.at).localeCompare(String(a.at)))

  function forget(key) {
    const db = load()
    const it = db.itens[key]
    delete db.itens[key]
    save(db)
    for (const f of it?.files || []) {
      try {
        rmSync(f.file, { force: true })
      } catch {}
    }
    return list()
  }

  return { skillDirs, exportar, list, forget }
}
