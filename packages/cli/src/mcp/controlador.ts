// Ferramentas MCP do controlador de contexto: a IA acha e carrega só o que a tarefa precisa, sob demanda,
// e liga um perfil inteiro quando a tarefa pede. Ranking local: sem rede e sem modelo.
import type { IA } from '@specialist-agent/core/controlador/tipos'
import type { Controlador } from '@specialist-agent/core/node/controlador/controlador'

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
      'Turn on a task profile (video, web, dados, jogos, dev, terminal, local, reversa or one of the user\'s) for this AI: its items come back from the library and the rest is stored. Reversible with "specialist-agent perfil --restaurar". MCP servers change in a new session.',
    curta: 'Turn on a task profile (video, web, dados, jogos...) and store the rest. Reversible.',
    inputSchema: { type: 'object', properties: { nome: { type: 'string' } }, required: ['nome'] },
  },
]

type Args = Record<string, unknown>

export function ferramentasDoControlador(ctl: () => Controlador, ia: () => IA) {
  return {
    achar_skills({ tarefa, limite = 5 }: Args) {
      const texto = String(tarefa || '').trim()
      if (!texto) return { error: 'Missing "tarefa".' }
      const r = ctl().achar(texto, { ia: ia(), limite: Number(limite) || 5 })
      return {
        itens: r.itens.map((i) => ({ id: i.id, nome: i.nome, tipo: i.tipo, resumo: i.resumo })),
        perfil: r.perfil?.id || null,
        dica: r.itens.length ? 'carregar_skill(id) for the best fit.' : 'Nothing stored fits; go on with what is loaded.',
      }
    },
    carregar_skill({ id }: Args) {
      if (!id) return { error: 'Missing "id".' }
      const r = ctl().carregar(String(id), { ia: ia() }) as Record<string, unknown>
      return r.erro ? { error: r.erro } : r
    },
    ativar_perfil({ nome }: Args) {
      if (!nome) return { error: 'Missing "nome".' }
      try {
        const r = ctl().aplicarPerfil(String(nome), ia())
        return {
          perfil: r.perfil,
          ligados: r.ligar.map((i) => i.id),
          guardados: r.guardar.length,
          economia: r.economia,
          erros: r.erros,
          reiniciar: r.reiniciar ? 'MCP servers, plugins and subagents change in a new session.' : null,
          voltar: 'specialist-agent perfil --restaurar',
        }
      } catch (e) {
        return { error: e instanceof Error ? e.message : String(e) }
      }
    },
  }
}
