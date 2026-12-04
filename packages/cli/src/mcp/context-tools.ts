// MCP tools of the context controller: the AI finds and loads only what the job needs, on demand,
// and sees what a profile would enable. Local ranking: no network and no model. No tool changes the disk.
// The controller is the specialist-context library; the tool names and the reply keys stay the ones the manager's
// router (`specialist-roteador`) and its users already know.
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { KIND_SEGMENT, type Ai, type ItemKind } from 'specialist-context'
import { MCP_CLIENTS } from '../context-controller.ts'

export const CONTEXT_TOOLS = [
  {
    name: 'achar_skills',
    description:
      "Find the user's stored skills, subagents, commands and MCP servers that fit a task. They live in the Specialist Agent library, out of the context, to save tokens. Local ranking, no network. Call it before work in a new area (video, web, data, games...); then call carregar_skill with an id.",
    curta: 'Find stored skills, agents and MCP servers for a task (local, no network).',
    inputSchema: { type: 'object', properties: { tarefa: { type: 'string', description: 'The task in a few words, e.g. "edit a video with captions"' }, limite: { type: 'number', minimum: 1, maximum: 10 } }, required: ['tarefa'] },
  },
  {
    name: 'carregar_skill',
    description: 'Return the instructions of one item found by achar_skills (progressive disclosure): follow them for this task. For a skill, also lists its other files to read when needed.',
    curta: 'Load the instructions of an item from achar_skills.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  },
  {
    name: 'ativar_perfil',
    description:
      "Preview a task profile (video, web, dados, jogos, dev, terminal, local, reversa or one of the user's) for this AI: what would come back from the library and what would be stored. It never changes the disk: tell the user to run the returned \"comando\" in a terminal to apply it.",
    curta: 'Preview a task profile (video, web, dados, jogos...). Never changes anything: returns the command for the user to run.',
    inputSchema: { type: 'object', properties: { nome: { type: 'string' } }, required: ['nome'] },
  },
]

type Args = Record<string, unknown>

/** The MCP client did not identify itself as one of the supported ones: nothing is read or changed in any AI. */
const UNKNOWN_CLIENT = `Unknown MCP client. Clients served: ${MCP_CLIENTS}.`

/** The library's texts name its own tools; this connector serves them under the manager's names. */
const LIBRARY_TOOL_NAMES: Record<string, string> = { find_skills: 'achar_skills', load_skill: 'carregar_skill', activate_profile: 'ativar_perfil' }
const managerTools = (text: unknown) => (typeof text === 'string' ? text.replace(/\b(find_skills|load_skill|activate_profile)\b/g, (n) => LIBRARY_TOOL_NAMES[n]!) : text)

/** The kind as the manager's replies always wrote it (agente, comando, regra, instrucoes): the same words as in the ids. */
const kindWord = (kind: unknown) => KIND_SEGMENT[kind as ItemKind] ?? kind

/** The library's `load` reply, with the keys this connector has always returned. */
function loadReply(r: Record<string, unknown>): Record<string, unknown> {
  if (r.error) return { error: managerTools(r.error) }
  const parts = r.parts as { id: string; name: string; kind: string }[] | undefined
  const out: Record<string, unknown> = { id: r.id, nome: r.name, tipo: kindWord(r.kind) }
  if ('instructions' in r) {
    out.instrucoes = r.instructions
    if ('folder' in r) Object.assign(out, { pasta: r.folder, arquivos: r.files })
    if ('note' in r) out.nota = managerTools(r.note)
    return out
  }
  return { ...out, ligado: r.enabled, ...(parts ? { partes: parts.map((p) => ({ id: p.id, nome: p.name, tipo: kindWord(p.kind) })) } : {}), comoLigar: managerTools(r.howToEnable) }
}

export function contextTools(ctl: () => ContextController, ai: () => Ai | null) {
  return {
    achar_skills({ tarefa, limite = 5 }: Args) {
      const text = String(tarefa || '').trim()
      if (!text) return { error: 'Missing "tarefa".' }
      const who = ai()
      if (!who) return { itens: [], perfil: null, aviso: UNKNOWN_CLIENT }
      const r = ctl().find(text, { ai: who, limit: Number(limite) || 5 })
      return {
        itens: r.items.map((i) => ({ id: i.id, nome: i.name, tipo: kindWord(i.kind), resumo: i.summary })),
        perfil: r.profile?.id || null,
        dica: r.items.length ? 'carregar_skill(id) for the best fit.' : 'Nothing stored fits; go on with what is loaded.',
      }
    },
    carregar_skill({ id }: Args) {
      if (!id) return { error: 'Missing "id".' }
      const who = ai()
      if (!who) return { error: UNKNOWN_CLIENT }
      return loadReply(ctl().load(String(id), { ai: who }))
    },
    ativar_perfil({ nome }: Args) {
      if (!nome) return { error: 'Missing "nome".' }
      const who = ai()
      if (!who) return { error: UNKNOWN_CLIENT }
      try {
        // Only simulates: the user is the one who changes the disk, in the terminal. There is no "confirmado": the AI does not confirm for them.
        const r = ctl().applyProfile(String(nome), who, { simulate: true })
        return {
          perfil: r.profile,
          ligados: r.enable.map((i) => i.id),
          guardados: r.store.length,
          economia: r.savings,
          reiniciar: r.restartNeeded ? 'MCP servers, plugins and subagents change in a new session.' : null,
          comando: `specialist-agent profile ${r.profile}`,
          aviso: 'Nothing was changed. Ask the user to run "comando" in a terminal to apply the profile.',
        }
      } catch (e) {
        return { error: e instanceof Error ? e.message : String(e) }
      }
    },
  }
}
