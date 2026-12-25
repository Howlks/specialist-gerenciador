// specialist-agent overlap: the same or similar skills, agents, commands and connectors in the global folder and in the
// projects. Only reads and suggests. The analysis is in the core (`@specialist-agent/core/node/overlap`).
import { homedir } from 'node:os'
import { OverlapError, analyzeOverlap, type OverlapReport } from '@specialist-agent/core/node/overlap'
import { PLAIN_ID } from '@specialist-agent/core/node/recommend'
import type { OverlapGroup, OverlapKind, OverlapPlace, OverlapType } from '@specialist-agent/core/overlap'
import { formatTokens } from 'specialist-context'
import { UsageError, flagText, type Flags } from '../args.ts'
import { aiNames, cliCatalogOrNull, readAi } from '../context-controller.ts'
import { say as tx } from '../lang.ts'
import { CLI, c, fail, say, tilde, wrap } from '../ui.ts'

const TYPE: Record<OverlapType, () => string> = {
  copy: () => tx('Cópias', 'Copies'),
  versions: () => tx('Versões diferentes', 'Different versions'),
  similar: () => tx('Parecidos', 'Similar'),
}
const KIND: Record<OverlapKind, () => string> = {
  skill: () => 'skill',
  agent: () => tx('agente', 'agent'),
  command: () => tx('comando', 'command'),
  mcp: () => tx('conector', 'connector'),
}

const where = (p: OverlapPlace) => (p.project === null ? 'global' : `${tx('projeto', 'project')} ${tilde(p.project)}`)

/** What the policy requires stays; only another name of the group may leave. */
function keepRequired(g: OverlapGroup): string {
  const names = g.required.join(', ')
  const others = g.names.filter((n) => !g.required.includes(n)).join(', ')
  const keep = tx(`A política da equipe exige ${names}: não apague nem guarde na biblioteca.`, `The team policy requires ${names}: do not delete it or store it in the library.`)
  if (g.type === 'versions') return `${keep} ${tx('Deixe todas na mesma versão.', 'Bring them all to the same version.')}`
  return others ? `${keep} ${tx(`Veja se faz o mesmo que ${others}; só o que a política não exige pode sair.`, `Check whether it does the same as ${others}; only what the policy does not require may leave.`)}` : keep
}

function suggestion(g: OverlapGroup, ai: string): string {
  switch (g.suggestion) {
    case 'keep-required':
      return keepRequired(g)
    case 'use-global':
      return tx('Fique com a global e apague a cópia destes projetos: ', 'Keep the global one and delete the copy in these projects: ') + g.places.filter((p) => p.project !== null).map((p) => tilde(p.project!)).join(', ')
    case 'move-to-global':
      return tx('Se usa em vários projetos, deixe um só na pasta global da IA e apague as cópias.', "If you use it in several projects, keep a single one in the AI's global folder and delete the copies.")
    case 'keep-one':
      return tx('Fique com uma só.', 'Keep a single one.') + (g.store && PLAIN_ID.test(g.store) ? ` ${CLI} library store ${g.store} --ai ${ai}` : '')
    case 'pick-version':
      return tx('Escolha a versão que vale e atualize ou apague as outras.', 'Pick the version you want and update or delete the others.')
    case 'check-same':
      return tx('Veja se fazem o mesmo e fique com um só.', 'Check whether they do the same thing and keep only one.') + (g.mostUsed ? tx(` O mais usado é ${g.mostUsed}.`, ` The most used is ${g.mostUsed}.`) : '')
  }
}

function showGroup(g: OverlapGroup, ai: string): void {
  say()
  say(`    ${c.bold(g.names.join(', '))}  ${c.dim(`${TYPE[g.type]()} · ${KIND[g.kind]()}`)}${g.similarity !== null ? c.dim(` · ${Math.floor(g.similarity * 100)}%`) : ''}  ${tx('sobra', 'left over')} ~${formatTokens(g.leftover)} tokens ${tx('por conversa', 'per conversation')}`)
  for (const p of g.places) {
    const notes = [p.enabled ? `~${formatTokens(p.tokens)} tokens` : tx('desligado', 'off')]
    if (g.type === 'versions' && p.path === g.newest) notes.push(tx('mais novo', 'newest'))
    if (p.differs.length) notes.push(`${tx('diferem', 'differ')}: ${p.differs.slice(0, 4).join(', ')}${p.differs.length > 4 ? ` +${p.differs.length - 4}` : ''}`)
    if (g.kind === 'mcp' && g.type === 'versions') notes.push(p.description)
    say(`      ${g.type === 'similar' ? `${p.name}: ` : ''}${where(p)}  ${c.dim(notes.join(' · '))}`)
  }
  if (g.uses30) say(c.dim(`      ${tx('Usos em 30 dias', 'Uses in 30 days')}: ${g.names.map((n) => (g.names.length > 1 ? `${n} ${g.uses30![n]}` : g.uses30![n])).join(', ')}`))
  say(wrap(suggestion(g, ai), 6))
}

export function showOverlap(r: OverlapReport): void {
  say()
  say(`  ${c.bold(tx('Sobreposição entre a pasta global e os projetos', 'Overlap between the global folder and the projects'))}`)
  say(c.dim(`  ${tx(`Projetos lidos: ${r.projects.length}`, `Projects read: ${r.projects.length}`)}${r.overLimit ? tx(` (${r.overLimit} ficaram de fora do limite)`, ` (${r.overLimit} left out by the limit)`) : ''}`))
  if (r.invalidPolicies.length) {
    say()
    say(c.yellow(wrap(tx(`A política tem problemas e não dá para saber o que ela exige: ${r.invalidPolicies.map(tilde).join(', ')}. Corrija antes de tirar algum item. Veja os problemas com: ${CLI} policy`, `The policy has problems, so what it requires is not known: ${r.invalidPolicies.map(tilde).join(', ')}. Fix it before taking any item out. See the problems with: ${CLI} policy`), 2)))
  }
  for (const a of r.ais) {
    say()
    say(`  ${c.bold(a.name)}`)
    if (!a.groups.length) say(c.dim(`    ${tx('Nenhuma sobreposição', 'No overlap')}`))
    for (const g of a.groups) showGroup(g, a.ai)
  }
  say()
  say(c.dim(`  ${tx('Nada foi mudado: isto só lê e sugere.', 'Nothing was changed: this only reads and suggests.')}`))
  say()
}

export function cmdOverlap(rest: string[], flags: Flags): number {
  if (rest.length) throw new UsageError(tx(`O comando overlap não recebe "${rest[0]}".`, `The command overlap does not take "${rest[0]}".`))
  const asked = readAi(flagText(flags, 'ai'))
  const folder = flagText(flags, 'folder')
  try {
    const r = analyzeOverlap({ home: homedir(), project: process.cwd(), catalog: cliCatalogOrNull, ...(folder !== undefined ? { folder } : {}), ...(asked && asked !== 'all' ? { ais: [asked] } : {}) })
    if (!r.ais.length) say(`  ${tx(`Não achei ${aiNames('nem')} neste computador.`, 'No supported AI was found on this computer.')}`)
    else showOverlap(r)
    return 0
  } catch (e) {
    if (!(e instanceof OverlapError)) throw e
    fail(`  ${tx(`Não é uma pasta: ${e.message}`, `Not a folder: ${e.message}`)}`)
    return 1
  }
}
