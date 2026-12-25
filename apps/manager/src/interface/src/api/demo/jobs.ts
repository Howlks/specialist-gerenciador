// Simulated demo jobs: the steps advance on their own and the log appears little by little.
import { AI_KINDS, AI_LABEL, INSTALL_AIS, RECIPE_TXT, type InstallAi, aiRecipe } from '@specialist-agent/core/ai-recipe'
import { STEP_TX_EN, TXT, planNotices, ruleCommand } from '@specialist-agent/core/plan'
import { refusalText, refusedItems } from '@specialist-agent/core/policy'
import type { Catalog, CatalogItem } from '../../../../shared/catalog'
import type { PolicyFiles } from '../../../../shared/policy'
import type { Hardware, Job, JobKind, JobStep, Lang, OS, Plan } from '../../../../shared/types'

type Emit = (job: Job) => void

/** Sample steps from the catalog, so the plan looks like the real one. */
function stepsFor(m: CatalogItem, os: OS, lang: Lang): JobStep[] {
  const i = m.i
  const msg = (lang === 'en' && m.en?.msg) || i.msg || ''
  if (i.t === 'cmd') return (i.c || []).map((c) => ({ k: 'shell', cmd: c }))
  if (i.t === 'one') return [{ k: 'shell', cmd: (os === 'win' ? i.win : i.mac) || '' }]
  if (i.t === 'pip') return [{ k: 'exec', file: 'uv', args: ['venv', '--python', '3.11'] }, { k: 'shell', cmd: 'uv pip install --torch-backend=auto ' + i.pkgs }]
  if (i.t === 'repo') return [{ k: 'exec', file: 'git', args: ['clone', '--depth', '1', i.url || '', i.dir || ''] }, ...(i.all || []).map((c): JobStep => ({ k: 'shell', cmd: c }))]
  if (i.t === 'skilldir') return [{ k: 'exec', file: 'git', args: ['clone', '--depth', '1', i.url || '', '~/.claude/skills/' + i.dir] }]
  if (i.t === 'agentfile') return [{ k: 'exec', file: 'git', args: ['clone', '--depth', '1', i.url || '', i.dir || ''] }, { k: 'fn', label: (i.agents || []).map((a) => a.name).join(', ') + ' → ~/.claude/agents' }]
  if (i.t === 'open') return [{ k: 'open', url: (os === 'win' ? i.win || i.mac : i.mac || i.win) || '' }, { k: 'note', text: msg }]
  // A rule in a set: the command, as in the agent's plan (core/rules-in-catalog.md R2).
  if (i.t === 'rulefile') return [{ k: 'note', text: (lang === 'en' ? STEP_TX_EN : TXT).rule(ruleCommand(m.id)) }]
  return [{ k: 'note', text: msg }]
}

const RECIPE_EN = {
  noRecipe: (ai: string) => `No recipe for ${ai}`,
  claudeOnly: (ai: string) => `No recipe for ${ai}: Claude Code only`,
  sharedSkills: (folder: string) => `The skill goes to ${folder}, the skills folder Cursor and Codex both read: it works in both, if they are on this computer.`,
}

/** The steps in another AI, by the same recipe the agent uses, or the reason there is none. */
function otherAiSteps(m: CatalogItem, ai: Exclude<InstallAi, 'claude'>, os: OS, lang: Lang, base: string): { steps: JobStep[] } | { skip: string } {
  const r = aiRecipe(m, ai, { os, base, home: '~', join: (...p) => p.join('/'), shell: (cmd) => ({ type: 'shell', cmd }), tx: lang === 'en' ? RECIPE_EN : RECIPE_TXT })
  if ('skip' in r) return r
  return {
    steps: r.steps.map((s): JobStep => {
      if (s.type === 'shell') return { k: 'shell', cmd: s.cmd }
      if (s.type === 'exec') return { k: 'exec', file: s.file, args: s.args }
      if (s.type === 'mcp') {
        const launch = 'url' in s.config ? s.config.url : [s.config.command, ...s.config.args].join(' ')
        return { k: 'fn', label: lang === 'en' ? `Register the ${s.name} connector in ${AI_LABEL[ai]}: ${launch}` : `Registrar o conector ${s.name} no ${AI_LABEL[ai]}: ${launch}` }
      }
      return { k: 'fn', label: 'text' in s ? s.text : '' }
    }),
  }
}

export function demoPlan(ids: string[], cat: Catalog, byId: Record<string, CatalogItem>, os: OS, lang: Lang, base: string, hw: Hardware, ai: InstallAi = 'claude', policy?: PolicyFiles): Plan {
  const refused = policy ? refusedItems(ids, byId, policy.sources) : []
  if (refused.length) return { ...demoPlan([], cat, byId, os, lang, base, hw, ai), refused: refused.map((r) => ({ id: r.id, name: byId[r.id]!.name, why: refusalText(r), via: r.via })) }
  const inAi = (m: CatalogItem) => AI_KINDS.includes(m.kind)
  const other = new Map(ai === 'claude' ? [] : ids.flatMap((id) => (byId[id] && inAi(byId[id]!) ? [[id, otherAiSteps(byId[id]!, ai, os, lang, base)] as const] : [])))
  const items = ids
    .filter((id) => byId[id])
    .map((id) => {
      const m = byId[id]!
      const status: Plan['items'][number]['status'] = ['open', 'info', 'rulefile'].includes(m.i.t) ? 'manual' : m.os && !m.os[os] ? 'skip' : 'install'
      const there = other.get(id)
      if (there && status !== 'skip') return { id, name: m.name, status: 'skip' in there ? ('skip' as const) : ('install' as const), reason: 'skip' in there ? there.skip : null, why: null, ai }
      return { id, name: m.name, status, reason: null, why: null, ai: inAi(m) ? ai : null }
    })
  const need = new Set<string>()
  items.filter((i) => i.status !== 'skip').forEach((i) => (byId[i.id]!.need || []).filter((x) => x !== 'claude' || !other.has(i.id)).forEach((x) => need.add(x)))
  const stepsIn = (id: string) => {
    const there = other.get(id)
    return there && 'steps' in there ? there.steps : stepsFor(byId[id]!, os, lang)
  }
  const steps: JobStep[] = [{ k: 'mkdir', path: base }]
  for (const i of items.filter((x) => x.status !== 'skip')) {
    steps.push({ k: 'header', itemId: i.id, label: byId[i.id]!.name }, ...stepsIn(i.id).map((st) => ({ ...st, itemId: i.id })))
  }
  // The warnings come from the same core calculation the agent uses.
  const notices = planNotices(items.map((i) => ({ m: byId[i.id]!, status: i.status })), cat, { byId }, { pc: hw.pc, torch: 'cuda' })
  const warnings = notices.map((n) => ({ k: n.k, ids: n.items.map((x) => x.m.id) }))
  return { items, prereqs: [...need].map((id) => ({ id, label: cat.prerequisites[id] || id, found: hw.prereqs[id] ?? null })), warnings, steps, base, torch: 'cuda', ai, destinations: [...INSTALL_AIS] }
}

export function createDemoJobs(emit: Emit, lang: Lang) {
  let jobs: Job[] = []
  let n = 0

  function run(kind: JobKind, title: string, steps: JobStep[], targets: string[], after?: () => void): Job {
    const j: Job = { id: 'd' + ++n, kind, title, targets, state: 'queued', createdAt: new Date().toISOString(), startedAt: null, endedAt: null, steps: steps.map((st) => ({ ...st, state: 'queued' })), log: [], approval: null, results: {} }
    jobs = [j, ...jobs]
    emit(j)
    let i = 0
    const tick = () => {
      if (j.state === 'canceled') return
      j.state = 'running'
      j.startedAt ||= new Date().toISOString()
      const st = j.steps[i]
      if (!st) {
        j.state = j.steps.some((x) => x.state === 'manual') ? 'manual' : 'done'
        j.endedAt = new Date().toISOString()
        after?.()
        emit({ ...j })
        return
      }
      if (st.k === 'header') {
        st.state = 'ok'
        j.results[st.itemId || st.key || ''] = 'ok'
      } else if (st.k === 'note' || st.k === 'open' || st.k === 'copy') {
        st.state = 'manual'
        if (st.itemId) j.results[st.itemId] = 'manual'
      } else {
        st.state = 'ok'
        const cmd = st.k === 'shell' ? st.cmd : st.k === 'exec' ? [st.file, ...(st.args || [])].join(' ') : st.label || ''
        if (cmd) j.log.push('$ ' + cmd)
        j.log.push(lang === 'en' ? '  ✓ done' : '  ✓ pronto')
      }
      i++
      emit({ ...j, steps: j.steps.map((x) => ({ ...x })), log: [...j.log] })
      setTimeout(tick, 650)
    }
    setTimeout(tick, 400)
    return { ...j }
  }

  return {
    run,
    list: () => jobs.map((j) => ({ ...j })),
    cancel(id: string) {
      const j = jobs.find((x) => x.id === id)
      if (j) {
        j.state = 'canceled'
        emit({ ...j })
      }
      return true
    },
    clear() {
      jobs = jobs.filter((j) => ['queued', 'running', 'waiting'].includes(j.state))
      return jobs.map((j) => ({ ...j }))
    },
  }
}
