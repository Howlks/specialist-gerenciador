import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CHECKS } from '../../../scripts/seguranca-regras.mjs'
import { SEG_IDS } from '@/lib/i18n/seg-ids'
import { TEXTOS, temChave } from '@/lib/i18n/textos'

const SRC = join(__dirname, '..', 'src')
const arquivos = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? arquivos(join(d, n)) : [join(d, n)]))

describe('dicionário', () => {
  it('toda chave tem português e inglês', () => {
    for (const [k, v] of Object.entries(TEXTOS)) expect([k, v.length === 2 && !!v[0].trim() && !!v[1].trim()]).toEqual([k, true])
  })
  it('textos dos scripts em inglês só com ASCII', () => {
    expect(Object.entries(TEXTOS).filter(([k, v]) => /^(sw|bat|cmd)\./.test(k) && /[^\x00-\x7f]/.test(v[1]))).toEqual([])
  })
  it('nenhum "em breve" ou "coming soon", fora da página Apoie (doação ainda não ligada, Pro e cursos)', () => {
    expect(Object.entries(TEXTOS).filter(([k, v]) => !k.startsWith('apoie.') && /em breve|coming soon/i.test(v.join(' ')))).toEqual([])
  })
  it('chaves montadas no código existem', () => {
    const dinamicas = [
      ...SEG_IDS.checks.flatMap((id) => [`seg.c.${id}`, `seg.cd.${id}`]),
      ...SEG_IDS.achados.map((id) => `seg.f.${id}`),
      ...['ok', 'atencao', 'risco'].flatMap((k) => [`seg.b.${k}`, `seg.sum.${k}`]),
      ...['risco', 'atencao', 'info'].map((k) => `seg.nv.${k}`),
      ...['ok', 'no', 'na'].map((k) => `seg.st.${k}`),
      ...['ok', 'slow', 'no', 'none'].map((k) => `pk.${k}`),
      ...['nvidia', 'amd', 'intel', 'apple', 'none'].flatMap((b) => [`pc.b.${b}`, `pc.o.${b}`]),
      ...['nvidia', 'amd', 'intel', 'apple'].map((b) => `pc.bl.${b}`),
      'pc.int.amd', 'pc.int.intel', 'pc.noteVar', 'pc.noteApple', 'pc.noteIntel',
      ...['win', 'mac', 'linux'].flatMap((o) => [`os.${o}`, `app.step1.${o}`, `app.step3.${o}`]),
      ...['f1', 'f2', 'f3', 'f4', 'f5'].flatMap((f) => [`ab.${f}T`, `ab.${f}D`]),
      ...['1', '2', '3', '4'].flatMap((n) => [`trust.${n}T`, `trust.${n}D`]),
      ...['cancelado', 'negado', 'rede', 'google', 'sem-login'].map((c) => `conta.erro.${c}`),
    ]
    expect(dinamicas.filter((k) => !temChave(k))).toEqual([])
  })
  it('segurança: as 8 verificações e os 22 avisos, os mesmos ids da checagem', () => {
    expect(SEG_IDS.checks).toEqual(['origem', 'licenca', 'manutencao', 'popular', 'comunidade', 'oficial', 'comandos', 'conteudo'])
    expect(SEG_IDS.achados).toHaveLength(22)
    expect([...SEG_IDS.checks]).toEqual(CHECKS)
    const pares = [...SEG_IDS.checks.map((id) => `seg.c.${id}`), ...['ok', 'atencao', 'risco'].map((k) => `seg.b.${k}`)]
    expect(pares.filter((k) => temChave(k) && TEXTOS[k][0] === TEXTOS[k][1])).toEqual([])
  })
  it('sem nomes antigos e sem "sem fins lucrativos" no código do site', () => {
    const texto = arquivos(SRC).map((f) => readFileSync(f, 'utf8')).join('\n')
    expect(texto).not.toMatch(/Plugaí|Plugai|PLUGAÍ|PLUGAI|Pacotaí|PlugPack/)
    expect(texto).not.toMatch(/sem fins lucrativos/i)
  })
})
