// "Regras e sobreposição" (manager/rules-and-overlap.md): the instruction and rule files each AI reads, and the CLAUDE.md
// that makes Claude Code read a project's AGENTS.md. The rules are packages/core's; the agent finds the projects, names them
// by an id and shows paths with `~`.
import { createContextController } from '@specialist-agent/core/node/context-controller'
import { InstructionsError, planUnify, readInstructions, writeUnify } from '@specialist-agent/core/node/instructions'
import { homeTilde, inLanguage } from '@specialist-agent/core/node/security-report'
import type { Catalog } from '../shared/catalog.ts'
import type { Lang, RulesView, UnifyResult } from '../shared/types.ts'
import { agentFileId } from './agent-sources.ts'
import type { Ctx } from './env.ts'
import { foldersToRead } from './hooks.ts'

export interface RulesDeps {
  ctx: Ctx
  catalog: () => Catalog | null
  /** The project folders the usage index knows, read when the call comes. */
  projects: () => readonly string[]
}

export function createRules({ ctx, catalog, projects }: RulesDeps) {
  const tilde = (p: string) => homeTilde(p, ctx.home)
  const known = () => foldersToRead(projects(), ctx).map((path) => ({ id: agentFileId(path), path }))

  function unifyOf(folder: string): RulesView['unify'] {
    try {
      const p = planUnify(folder, ctx.home)
      return { status: p.status, file: tilde(p.file), text: p.text.trim() }
    } catch (e) {
      if (!(e instanceof InstructionsError)) throw e
      return e.code === 'unreadable' ? { status: 'unreadable', file: tilde(folder), text: e.message } : null
    }
  }

  /** Reads only (R2 to R5). An id that is no longer known reads as no project. */
  function view(id: string | null, lang: Lang): RulesView {
    return inLanguage(lang, () => {
      const list = known()
      const project = list.find((p) => p.id === id) ?? null
      const ctl = createContextController({ home: ctx.home, project: project?.path ?? null, env: ctx.env, os: ctx.os, catalog: catalog() })
      const read = readInstructions(ctl)
      return {
        ais: read.ais.map((r) => ({
          ai: r.ai,
          name: r.name,
          total: r.total,
          files: r.files.map((f) => ({
            id: f.id,
            kind: f.kind,
            name: f.name,
            path: tilde(f.path),
            state: f.state,
            tokens: f.tokens,
            cost: f.cost,
            movable: f.manageable && f.scope !== 'project',
            ...(f.reason ? { reason: f.reason } : {}),
            imports: f.imports.map((i) => ({ path: tilde(i.path), state: i.state, tokens: i.tokens })),
            ...(f.truncated ? { truncated: true as const } : {}),
          })),
        })),
        others: read.others.map((o) => ({ ...o, path: tilde(o.path) })),
        projects: list.map((p) => ({ id: p.id, path: tilde(p.path) })).sort((a, b) => a.path.localeCompare(b.path)),
        project: project?.id ?? null,
        unify: project && unifyOf(project.path),
      }
    })
  }

  /** Creates the CLAUDE.md, planned again now: a file that showed up in the meantime stays as it is (R6). */
  function unify(id: string): UnifyResult | null {
    const project = known().find((p) => p.id === id)
    if (!project) return null
    try {
      const plan = planUnify(project.path, ctx.home)
      writeUnify(plan)
      return { ok: true, file: tilde(plan.file) }
    } catch (e) {
      if (!(e instanceof InstructionsError)) throw e
      return { ok: false, error: e.code, detail: e.message }
    }
  }

  return { view, unify }
}

export type Rules = ReturnType<typeof createRules>
