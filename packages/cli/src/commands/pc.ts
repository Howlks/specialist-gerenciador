// specialist-gerenciador pc [--gpu] [--vram] [--ram]
import { byStars, indexCatalog } from '@specialist-agent/core/catalog'
import { applyOverrides, currentOS, describeGPU, OS_NAMES, pcKnown, verdict } from '@specialist-agent/core/hardware'
import { detectHardware } from '@specialist-agent/core/node/hardware'
import { hasPrereq } from '@specialist-agent/core/node/prereqs'
import { PRE_LABELS, PRE_ORDER } from '@specialist-agent/core/prereqs'
import type { CatalogItem, Verdict, VerdictKind } from '@specialist-agent/core/types'
import { flagText, type Flags } from '../args.ts'
import { getCatalog } from '../context.ts'
import { CLI, c, field, say, wrap } from '../ui.ts'

type Group = { m: CatalogItem; v: Verdict }[]

export async function cmdPC(flags: Flags): Promise<number> {
  const res = await getCatalog({})
  const cat = res.catalog
  const index = indexCatalog(cat)
  const os = currentOS(process.platform)
  const pc = applyOverrides(detectHardware({ os }), { gpu: flagText(flags, 'gpu'), vram: flagText(flags, 'vram'), ram: flagText(flags, 'ram') })
  say()
  say('  ' + c.bold('Seu computador'))
  field('Sistema', OS_NAMES[os])
  field('Placa de vídeo', describeGPU(pc) + (pc.source ? c.dim(` (${pc.source})`) : ''))
  field('Memória (RAM)', pc.ram != null ? `${pc.ram} GB` : 'desconhecida')
  const labels: Record<string, string> = { ...PRE_LABELS, ...cat.prerequisitos }
  field('Ferramentas', PRE_ORDER.map((id) => (hasPrereq(id, os) ? c.green('✓ ') : c.red('✗ ')) + labels[id]).join('  '))
  if (pc.note) say(c.yellow(wrap(pc.note, 2)))
  if (!pcKnown(pc)) {
    say()
    say(c.yellow(wrap(pc.brand ? 'Não sei quanta memória a sua placa tem. Informe com --vram:' : 'Não consegui identificar a placa de vídeo. Diga qual é:', 2)))
    say(`    ${CLI} pc --gpu nvidia --vram 8 --ram 16   ${c.dim('placa NVIDIA com 8 GB')}`)
    say(`    ${CLI} pc --gpu none                       ${c.dim('sem placa de vídeo')}`)
  }
  const groups: Record<'ok' | 'slow' | 'no' | 'none', Group> = { ok: [], slow: [], no: [], none: [] }
  const groupOf = (k: VerdictKind) => (k === 'slow' || k === 'no' || k === 'none' ? groups[k] : groups.ok)
  for (const m of cat.itens.filter((x) => x.env.includes('app')).sort(byStars)) {
    const v = verdict(m, pc, index.byId)
    groupOf(v.k).push({ m, v })
  }
  if (groups.ok.length) {
    say()
    say('  ' + c.green(c.bold(`Rodam bem (${groups.ok.length})`)))
    say(wrap(groups.ok.map((x) => x.m.name).join(', '), 4))
  }
  if (groups.slow.length) {
    say()
    say('  ' + c.yellow(c.bold(`Rodam, mas devagar ou no limite (${groups.slow.length})`)))
    groups.slow.forEach((x) => say(`    ${x.m.name} ${c.dim(x.m.id)} · ${x.v.t}`))
  }
  if (groups.no.length) {
    say()
    say('  ' + c.red(c.bold(`Não rodam bem (${groups.no.length})`)))
    groups.no.forEach((x) => say(`    ${x.m.name} ${c.dim(x.m.id)} · ${x.v.d}`))
  }
  if (groups.none.length) {
    say()
    say('  ' + c.bold(`Sem como saber ainda (${groups.none.length})`) + c.dim(' · dependem da placa de vídeo'))
    say(wrap(groups.none.map((x) => x.m.name).join(', '), 4))
  }
  say()
  say(`  Detalhes de um programa  ${CLI} catalogo <id>`)
  if (pcKnown(pc) && flags.gpu == null && flags.vram == null) say(c.dim(`  A detecção errou? Informe: ${CLI} pc --gpu nvidia --vram 8 --ram 16`))
  say()
  return 0
}
