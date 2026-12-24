// Simulated demo jobs: the steps advance on their own and the log appears little by little.
import { planNotices } from '@specialist-agent/core/plan'
import type { Catalog, CatalogItem } from '../../../../shared/catalog'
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
  return [{ k: 'note', text: msg }]
}

export function demoPlan(ids: string[], cat: Catalog, byId: Record<string, CatalogItem>, os: OS, lang: Lang, base: string, hw: Hardware): Plan {
  const items = ids
    .filter((id) => byId[id])
    .map((id) => {
      const m = byId[id]!
      const status: Plan['items'][number]['status'] = ['open', 'info'].includes(m.i.t) ? 'manual' : m.os && !m.os[os] ? 'skip' : 'install'
      return { id, name: m.name, status, reason: null, why: null }
    })
  const need = new Set<string>()
  items.forEach((i) => (byId[i.id]!.need || []).forEach((x) => need.add(x)))
  const steps: JobStep[] = [{ k: 'mkdir', path: base }]
  for (const i of items.filter((x) => x.status !== 'skip')) {
    steps.push({ k: 'header', itemId: i.id, label: byId[i.id]!.name }, ...stepsFor(byId[i.id]!, os, lang).map((st) => ({ ...st, itemId: i.id })))
  }
  // The warnings come from the same core calculation the agent uses.
  const notices = planNotices(items.map((i) => ({ m: byId[i.id]!, status: i.status })), cat, { byId }, { pc: hw.pc, torch: 'cuda' })
  const warnings = notices.map((n) => ({ k: n.k, ids: n.items.map((x) => x.m.id) }))
  return { items, prereqs: [...need].map((id) => ({ id, label: cat.prerequisites[id] || id, found: hw.prereqs[id] ?? null })), warnings, steps, base, torch: 'cuda' }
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
