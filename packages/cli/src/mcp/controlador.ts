// MCP tools of the context controller: the AI finds and loads only what the job needs, on demand,
// and sees what a profile would enable. Local ranking: no network and no model. No tool changes the disk.
import type { IA } from '@specialist-agent/core/controlador/tipos'
import type { Controlador } from '@specialist-agent/core/node/controlador/controlador'
import { CLIENTES_MCP } from '../controlador.ts'

export const TOOLS_CONTROLADOR = [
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
const DESCONHECIDO = `Unknown MCP client. Clients served: ${CLIENTES_MCP}.`

export function ferramentasDoControlador(ctl: () => Controlador, ia: () => IA | null) {
  return {
    achar_skills({ tarefa, limite = 5 }: Args) {
      const texto = String(tarefa || '').trim()
      if (!texto) return { error: 'Missing "tarefa".' }
      const quem = ia()
      if (!quem) return { itens: [], perfil: null, aviso: DESCONHECIDO }
      const r = ctl().achar(texto, { ia: quem, limite: Number(limite) || 5 })
      return {
        itens: r.itens.map((i) => ({ id: i.id, nome: i.nome, tipo: i.tipo, resumo: i.resumo })),
        perfil: r.perfil?.id || null,
        dica: r.itens.length ? 'carregar_skill(id) for the best fit.' : 'Nothing stored fits; go on with what is loaded.',
      }
    },
    carregar_skill({ id }: Args) {
      if (!id) return { error: 'Missing "id".' }
      const quem = ia()
      if (!quem) return { error: DESCONHECIDO }
      const r = ctl().carregar(String(id), { ia: quem }) as Record<string, unknown>
      return r.erro ? { error: r.erro } : r
    },
    ativar_perfil({ nome }: Args) {
      if (!nome) return { error: 'Missing "nome".' }
      const quem = ia()
      if (!quem) return { error: DESCONHECIDO }
      try {
        // Only simulates: the user is the one who changes the disk, in the terminal. There is no "confirmado": the AI does not confirm for them.
        const r = ctl().aplicarPerfil(String(nome), quem, { simular: true })
        return {
          perfil: r.perfil,
          ligados: r.ligar.map((i) => i.id),
          guardados: r.guardar.length,
          economia: r.economia,
          reiniciar: r.reiniciar ? 'MCP servers, plugins and subagents change in a new session.' : null,
          comando: `specialist-agent profile ${r.perfil}`,
          aviso: 'Nothing was changed. Ask the user to run "comando" in a terminal to apply the profile.',
        }
      } catch (e) {
        return { error: e instanceof Error ? e.message : String(e) }
      }
    },
  }
}
