import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CHECKS, FINDING_IDS } from '../../../scripts/security-rules.mjs'
import { SECURITY_IDS } from '@/lib/i18n/security-ids'
import { TEXTS, hasKey } from '@/lib/i18n/texts'
import { PACK_TABS } from '@/features/packs/pack-tabs'

const SRC = join(__dirname, '..', 'src')
const files = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? files(join(d, n)) : [join(d, n)]))

describe('dictionary', () => {
  it('every key has Portuguese and English', () => {
    for (const [k, v] of Object.entries(TEXTS)) expect([k, v.length === 2 && !!v[0].trim() && !!v[1].trim()]).toEqual([k, true])
  })
  it('"mod" is only the kind of item: a Portuguese text says it where the English one does, and an item is an "item"', () => {
    const mod = /\bmods?\b/i
    expect(Object.entries(TEXTS).filter(([, [pt, en]]) => mod.test(pt) !== mod.test(en))).toEqual([])
    expect([TEXTS['ruler.n'], TEXTS['ruler.n.1'], TEXTS['set.emptyExplore']]).toEqual([['{n} itens no setup', '{n} items in your setup'], ['1 item no setup', '1 item in your setup'], ['Explorar itens', 'Explore items']])
  })
  it('English script texts only in ASCII', () => {
    expect(Object.entries(TEXTS).filter(([k, v]) => /^(sw|bat|cmd)\./.test(k) && /[^\x00-\x7f]/.test(v[1]))).toEqual([])
  })
  it('script texts have no double quote, $, backtick or backslash, which would break a quoted line', () => {
    expect(Object.entries(TEXTS).filter(([k, v]) => k.startsWith('sw.') && v.some((s) => /["$`\\]/.test(s)))).toEqual([])
  })
  it('no "em breve" or "coming soon", outside the Support page (donations not yet turned on, Pro and courses)', () => {
    expect(Object.entries(TEXTS).filter(([k, v]) => !k.startsWith('supportPage.') && /em breve|coming soon/i.test(v.join(' ')))).toEqual([])
  })
  it('keys built in the code exist', () => {
    const dynamicKeys = [
      ...SECURITY_IDS.checks.flatMap((id) => [`security.c.${id}`, `security.cd.${id}`]),
      ...SECURITY_IDS.findings.map((id) => `security.f.${id}`),
      ...['ok', 'warning', 'risk'].flatMap((k) => [`security.b.${k}`, `security.sum.${k}`, `security.sum.rev.${k}`]),
      ...['risk', 'warning', 'info'].map((k) => `security.nv.${k}`),
      ...['ok', 'no', 'na'].map((k) => `security.st.${k}`),
      ...['ok', 'slow', 'no', 'none'].map((k) => `pk.${k}`),
      ...PACK_TABS.map((t) => `pp.t.${t}`),
      ...['nvidia', 'amd', 'intel', 'apple', 'none'].flatMap((b) => [`pc.b.${b}`, `pc.o.${b}`]),
      ...['nvidia', 'amd', 'intel', 'apple'].map((b) => `pc.bl.${b}`),
      'pc.int.amd', 'pc.int.intel', 'pc.noteVar', 'pc.noteApple', 'pc.noteIntel',
      ...['win', 'mac', 'linux'].flatMap((o) => [`os.${o}`, `app.step1.${o}`, `app.step3.${o}`, `account.os.${o}`]),
      ...['1', '2', '3', '4'].flatMap((n) => [`trust.${n}T`, `trust.${n}D`]),
      ...['canceled', 'denied', 'network', 'google', 'signed-out'].map((c) => `account.error.${c}`),
    ]
    expect(dynamicKeys.filter((k) => !hasKey(k))).toEqual([])
  })
  it('security: the 8 checks and the 24 warnings, the same ids as the check', () => {
    expect(SECURITY_IDS.checks).toEqual(['origem', 'licenca', 'manutencao', 'popular', 'comunidade', 'oficial', 'comandos', 'conteudo'])
    expect(SECURITY_IDS.findings).toHaveLength(25)
    // Every item has its repository read now (catalog-security R4): the check text no longer leaves programs out.
    expect(TEXTS['security.cd.conteudo'].join(' ')).not.toMatch(/Programas não passam|Apps aren't scanned|skills e dos plugins/)
    expect([...SECURITY_IDS.checks]).toEqual(CHECKS)
    // The warnings are the finding ids of the scan rules, not a hand-made copy: a new finding needs its text here.
    expect([...SECURITY_IDS.findings].sort()).toEqual([...FINDING_IDS].sort())
    const pairs = [...SECURITY_IDS.checks.map((id) => `security.c.${id}`), ...['ok', 'warning', 'risk'].map((k) => `security.b.${k}`)]
    expect(pairs.filter((k) => hasKey(k) && TEXTS[k][0] === TEXTS[k][1])).toEqual([])
  })
  it('no old names and no "sem fins lucrativos" in the site code', () => {
    const text = files(SRC).map((f) => readFileSync(f, 'utf8')).join('\n')
    expect(text).not.toMatch(/Plugaí|Plugai|PLUGAÍ|PLUGAI|Pacotaí|PlugPack/)
    expect(text).not.toMatch(/sem fins lucrativos/i)
  })
})
