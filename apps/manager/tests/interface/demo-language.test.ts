/** @vitest-environment jsdom */
// The demo answers in the language of the window, whatever the browser speaks, and has a step for every kind of item.
import { expect, test } from 'vitest'
import { INSTALL_AIS } from '@specialist-agent/core/ai-recipe'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { planRuleGoes } from '../../src/shared/rule-plan'
import type { JobStep } from '../../src/shared/types'

const textOf = (s: JobStep) => (s.k === 'note' ? s.text : s.k === 'fn' || s.k === 'header' ? s.label : 'x')

async function demo(lang: 'pt' | 'en') {
  const api = createDemoApi()
  await api.settings({ lang })
  return api
}

test('a rule goes into the AI that was chosen with a step of its own, or stays out when the AI has no file for it', async () => {
  for (const lang of ['pt', 'en'] as const) {
    const api = await demo(lang)
    for (const ai of INSTALL_AIS) {
      const plan = await api.plan(['rule-comments-why'], ai)
      const goes = planRuleGoes(plan.rules!.find((r) => r.id === 'rule-comments-why')!)
      expect(plan.items[0], `${lang} ${ai}`).toMatchObject({ ai, status: goes ? 'install' : 'skip' })
      const own = plan.steps.filter((s) => s.itemId === 'rule-comments-why' && s.k !== 'header').map(textOf)
      expect(own, `${lang} ${ai}`).toEqual(goes ? [expect.stringContaining('rule-comments-why')] : [])
      if (ai === 'claude') expect(goes).toBe(true)
    }
  }
})

test('no item of the catalog has a step without text', async () => {
  const api = await demo('en')
  const { catalog } = await api.boot()
  for (const m of catalog.items) {
    const plan = await api.plan([m.id], 'claude')
    for (const s of plan.steps) expect(textOf(s)?.trim(), m.id).toBeTruthy()
  }
})

test('the plan and the jobs name the item in the language of the window', async () => {
  const names = { pt: 'Skills do Emil Kowalski', en: "Emil Kowalski's skills" }
  for (const lang of ['pt', 'en'] as const) {
    const api = await demo(lang)
    const plan = await api.plan(['emil'], 'claude')
    expect(plan.items[0]!.name).toBe(names[lang])
    const job = await api.toggle('skill:emil-design-eng', false)
    expect(job!.title).toContain(names[lang])
    expect(job!.steps.find((s) => s.k === 'header')).toMatchObject({ label: names[lang] })
  }
})

test('the profiles follow the window when its language changes, and name an item as it was installed', async () => {
  const api = await demo('pt')
  const pt = await api.profiles()
  await api.settings({ lang: 'en' })
  const en = await api.profiles()
  expect(en.profiles.map((p) => p.id)).toEqual(pt.profiles.map((p) => p.id))
  expect(en.profiles.map((p) => p.name)).not.toEqual(pt.profiles.map((p) => p.name))
  for (const p of en.profiles) expect(p.name + p.description, p.id).not.toMatch(/[ãçéíóõâê]/)
  const claude = en.ais.find((a) => a.ai === 'claude')!
  expect(claude.items.map((i) => i.name)).toContain('emil-design-eng')
})
