// Simple zip (deflate or stored, whichever is smaller), with UTF-8 names. No dependencies.
import zlib from 'node:zlib'

let TABELA: Uint32Array | null = null

/** CRC-32 of the zip. Newer Node already has zlib.crc32; the table stays as a fallback. */
export function crc32(buf: Uint8Array): number {
  const native = (zlib as { crc32?: (b: Uint8Array) => number }).crc32
  if (typeof native === 'function') return native(buf) >>> 0
  if (!TABELA) {
    TABELA = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      TABELA[n] = c >>> 0
    }
  }
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = TABELA[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export function zipFiles(files: { name: string; data: Buffer }[], agora = new Date()): Buffer {
  const hora = ((agora.getHours() & 31) << 11) | ((agora.getMinutes() & 63) << 5) | ((agora.getSeconds() / 2) & 31)
  const data = (((agora.getFullYear() - 1980) & 127) << 9) | (((agora.getMonth() + 1) & 15) << 5) | (agora.getDate() & 31)
  const locais: Buffer[] = []
  const central: Buffer[] = []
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
