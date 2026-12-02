// Pix "copia e cola" (Banco Central BR Code) with the CRC16-CCITT at the end.
import { withoutAccents } from '@/lib/format'

export interface PixKey {
  chave: string
  nome?: string
  cidade?: string
}

const field = (id: string, v: string) => id + String(v.length).padStart(2, '0') + v

export function crc16(s: string): string {
  let c = 0xffff
  for (let i = 0; i < s.length; i++) {
    c ^= s.charCodeAt(i) << 8
    for (let j = 0; j < 8; j++) {
      c = c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1
      c &= 0xffff
    }
  }
  return c.toString(16).toUpperCase().padStart(4, '0')
}

const clean = (s: string | undefined, n: number) =>
  withoutAccents(String(s || ''))
    .replace(/[^A-Za-z0-9 .-]/g, '')
    .toUpperCase()
    .trim()
    .slice(0, n)
    .trim()

export function pixPayload(p: PixKey): string {
  const account = field('00', 'br.gov.bcb.pix') + field('01', String(p.chave).trim())
  const base =
    field('00', '01') + field('26', account) + field('52', '0000') + field('53', '986') + field('58', 'BR') +
    field('59', clean(p.nome, 25) || 'APOIO') + field('60', clean(p.cidade, 15) || 'BRASIL') + field('62', field('05', '***')) + '6304'
  return base + crc16(base)
}
