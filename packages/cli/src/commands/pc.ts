// specialist-agent pc [--gpu] [--vram] [--ram]
import { byStars, indexCatalog } from '@specialist-agent/core/catalog'
import { applyOverrides, currentOS, describeGPU, gpuNote, OS_NAMES, pcKnown, verdict } from '@specialist-agent/core/hardware'
import { detectHardware } from '@specialist-agent/core/node/hardware'
import { hasPrereq } from '@specialist-agent/core/node/prereqs'
import { PRE_LABELS, PRE_ORDER } from '@specialist-agent/core/prereqs'
import type { CatalogItem, Verdict, VerdictKind } from '@specialist-agent/core/types'
import { flagText, type Flags } from '../args.ts'
import { getCatalog } from '../context.ts'
import { CLI, c, field, say, wrap } from '../ui.ts'
import { langOf, say as tx } from '../lang.ts'

/** Where the detection came from: a tool's name, or one of the two words the core writes in Portuguese. */
const sourceName = (source: string) => (source === 'informado' ? tx(source, 'given') : source === 'processador' ? tx(source, 'processor') : source)

type Group = { m: CatalogItem; v: Verdict }[]

export async function cmdPC(flags: Flags): Promise<number> {
  const res = await getCatalog({})
  const cat = res.catalog
  const index = indexCatalog(cat)
  const os = currentOS(process.platform)
  const pc = applyOverrides(detectHardware({ os }), { gpu: flagText(flags, 'gpu'), vram: flagText(flags, 'vram'), ram: flagText(flags, 'ram') }, langOf())
  say()
  say('  ' + c.bold(tx('Seu computador', 'Your computer')))
  field(tx('Sistema', 'System'), OS_NAMES[os])
  field(tx('Placa de vídeo', 'Graphics card'), describeGPU(pc, langOf()) + (pc.source ? c.dim(` (${sourceName(pc.source)})`) : ''))
  field(tx('Memória (RAM)', 'Memory (RAM)'), pc.ram != null ? `${pc.ram} GB` : tx('desconhecida', 'unknown'))
  const labels: Record<string, string> = { ...PRE_LABELS, ...cat.prerequisites }
  field(tx('Ferramentas', 'Tools'), PRE_ORDER.map((id) => (hasPrereq(id, os) ? c.green('✓ ') : c.red('✗ ')) + labels[id]).join('  '))
  if (pc.note) say(c.yellow(wrap(gpuNote(pc.note, langOf()), 2)))
  if (!pcKnown(pc)) {
    say()
    say(c.yellow(wrap(pc.brand ? tx('Não sei quanta memória a sua placa tem. Informe com --vram:', 'The memory of your card is unknown. Tell it with --vram:') : tx('Não consegui identificar a placa de vídeo. Diga qual é:', 'Could not identify the graphics card. Say which one it is:'), 2)))
    say(`    ${CLI} pc --gpu nvidia --vram 8 --ram 16   ${c.dim(tx('placa NVIDIA com 8 GB', 'NVIDIA card with 8 GB'))}`)
    say(`    ${CLI} pc --gpu none                       ${c.dim(tx('sem placa de vídeo', 'no graphics card'))}`)
  }
  const groups: Record<'ok' | 'slow' | 'no' | 'none', Group> = { ok: [], slow: [], no: [], none: [] }
  const groupOf = (k: VerdictKind) => (k === 'slow' || k === 'no' || k === 'none' ? groups[k] : groups.ok)
  for (const m of cat.items.filter((x) => x.env.includes('app')).sort(byStars)) {
    const v = verdict(m, pc, index.byId, langOf())
    groupOf(v.k).push({ m, v })
  }
  if (groups.ok.length) {
    say()
    say('  ' + c.green(c.bold(tx(`Rodam bem (${groups.ok.length})`, `Run well (${groups.ok.length})`))))
    say(wrap(groups.ok.map((x) => x.m.name).join(', '), 4))
  }
  if (groups.slow.length) {
    say()
    say('  ' + c.yellow(c.bold(tx(`Rodam, mas devagar ou no limite (${groups.slow.length})`, `Run, but slowly or at the limit (${groups.slow.length})`))))
    groups.slow.forEach((x) => say(`    ${x.m.name} ${c.dim(x.m.id)} · ${x.v.t}`))
  }
  if (groups.no.length) {
    say()
    say('  ' + c.red(c.bold(tx(`Não rodam bem (${groups.no.length})`, `Do not run well (${groups.no.length})`))))
    groups.no.forEach((x) => say(`    ${x.m.name} ${c.dim(x.m.id)} · ${x.v.d}`))
  }
  if (groups.none.length) {
    say()
    say('  ' + c.bold(tx(`Sem como saber ainda (${groups.none.length})`, `Unknown for now (${groups.none.length})`)) + c.dim(tx(' · dependem da placa de vídeo', ' · depend on the graphics card')))
    say(wrap(groups.none.map((x) => x.m.name).join(', '), 4))
  }
  say()
  say(tx(`  Detalhes de um programa  ${CLI} catalog <id>`, `  Details of a program  ${CLI} catalog <id>`))
  if (pcKnown(pc) && flags.gpu == null && flags.vram == null) say(c.dim(tx(`  A detecção errou? Informe: ${CLI} pc --gpu nvidia --vram 8 --ram 16`, `  Wrong detection? Tell it: ${CLI} pc --gpu nvidia --vram 8 --ram 16`)))
  say()
  return 0
}
