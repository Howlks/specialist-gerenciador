// Pix "copia e cola" (Banco Central BR Code) with the CRC16-CCITT at the end.
import { semAcento } from '@/lib/formato'

export interface ChavePix {
  chave: string
  nome?: string
  cidade?: string
}

const campo = (id: string, v: string) => id + String(v.length).padStart(2, '0') + v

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

const limpo = (s: string | undefined, n: number) =>
  semAcento(String(s || ''))
    .replace(/[^A-Za-z0-9 .-]/g, '')
    .toUpperCase()
    .trim()
    .slice(0, n)
    .trim()

export function pixPayload(p: ChavePix): string {
  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', String(p.chave).trim())
  const base =
    campo('00', '01') + campo('26', conta) + campo('52', '0000') + campo('53', '986') + campo('58', 'BR') +
    campo('59', limpo(p.nome, 25) || 'APOIO') + campo('60', limpo(p.cidade, 15) || 'BRASIL') + campo('62', campo('05', '***')) + '6304'
  return base + crc16(base)
}
