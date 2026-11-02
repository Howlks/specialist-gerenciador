// "Ache o seu pack": escolhe só entre os packs e projetos do catálogo, por palavras, no navegador.
// Sem IA, sem custo e sem enviar nada. Palavras em português e em inglês.
import { CATALOGO, ITENS, LIMITE_ESTRELAS, PACKS, itemPorId, type Item, type Pack } from '@/lib/catalogo'
import { semAcento } from '@/lib/formato'
import type { Tradutor } from '@/lib/i18n/traduzir'
import { nivelSeg } from '../seguranca/seguranca'
import type { NivelVeredito } from '../meu-pc/veredito'

// liga palavras às categorias dos itens
const SIN: Record<string, string[]> = {
  voz: ['voz', 'narr', 'locu', 'falar', 'clonar', 'audio', 'podcast', 'elevenlabs', 'voice', 'speech', 'clone'],
  dub: ['dubl', 'traduz', 'idioma', 'outra lingua', 'dubb', ' dub ', 'translat', 'another language', 'other language'],
  legenda: ['legenda', 'transcre', 'whisper', 'subtitl', 'caption', 'transcri'],
  video: ['video', 'youtube', 'shorts', 'reels', 'tiktok', 'canal', 'filme', 'channel', 'movie', 'film'],
  img: ['imagem', 'foto', 'arte', 'thumbnail', 'capa', 'desenho', 'ilustra', 'fundo', 'image', 'photo', 'picture', 'drawing', 'illustrat', 'album cover', 'cover art'],
  sites: ['site', 'landing', 'pagina', 'app', 'tela', 'loja', 'sistema', 'saas', 'website', 'web page', 'online store', 'screen'],
  design: ['bonit', 'design', 'visual', 'animad', 'interface', 'elegante', 'beautiful', 'pretty', 'stunning', 'polished'],
  anim: ['anima', 'motion'],
  jogos: ['jogo', 'game', 'roblox', 'godot', 'unity', '3d'],
  musica: ['musica', 'beat', 'cantar', 'instrument', 'clipe', 'music', 'song', 'singing'],
  avatar: ['avatar', 'rosto', 'apresentador', ' face ', 'my face', 'presenter'],
  codigo: ['codigo', 'programar', 'dev', 'bug', 'teste', 'agente', 'refator', 'revis', 'code', 'coding', 'program', ' test', 'agent', 'refactor', 'review'],
  mods: ['mod ', 'tema', 'barra de status', 'visual do claude', 'theme', 'status bar', 'statusline', 'terminal'],
  pixel: ['pixel', 'escritorio', 'bichinho', 'como jogo', 'como num jogo', 'como um jogo', 'agentes como', 'agentes trabalhando', 'ver meus agentes', 'desktop pet', 'like a game', 'agents working', 'watch my agents'],
  local: ['gratis', 'local', 'offline', 'sem pagar', 'ollama', 'privacidade', 'sem internet', 'free', 'private', 'privacy', 'no internet'],
  auto: ['automa', 'n8n', 'zapier', 'fluxo', 'integra', 'workflow'],
  docs: ['documento', 'pdf', 'planilha', 'word', 'excel', 'powerpoint', 'slide', 'document', 'spreadsheet'],
  youtube: ['youtube', 'canal', 'channel'],
}
const PESO: Record<string, number> = { dub: 2.5, legenda: 2, avatar: 2, musica: 2, jogos: 2, pixel: 3, local: 2, auto: 2, docs: 2, voz: 1.5, img: 1.5, anim: 1.5, mods: 1.5 }
// palavras que puxam o tema de um pack; um tema novo também casa pelo próprio nome
const TEMA_SIN: Record<string, string[]> = {
  jogos: ['jogo', 'game', 'roblox', 'unity', 'unreal', 'godot', 'phaser', 'sprite', ' 3d', 'personagem', ' rpg', 'character'],
  design: ['site', 'landing', 'pagina', 'design', 'bonit', 'animad', 'interface', 'loja', 'website', 'web page', ' app ', 'tela', 'screen', 'beautiful'],
  midia: ['video', 'voz', 'dubl', 'legenda', 'podcast', 'shorts', 'reels', 'musica', 'clipe', 'imagem', 'foto', 'avatar', 'narr', 'voice', ' dub', 'subtitl', 'music', 'image', 'photo', 'youtube', 'canal', 'channel'],
  dev: ['codigo', 'programa', ' dev', ' bug', 'teste', 'refator', ' code', 'coding', 'debug', ' test'],
  terminal: ['terminal', ' mod ', ' mods', 'skin', 'barra', 'statusline', 'status bar', 'token', 'painel', 'dashboard'],
  local: ['gratis', 'local', 'offline', 'privacidade', 'sem internet', 'ollama', 'automa', 'n8n', ' free', 'private', 'privacy', 'no internet', 'sem pagar'],
  reversa: ['engenharia reversa', 'reverse engineer', 'reversa', 'descompil', 'decompil', 'disassembl', 'desmont', 'binario', 'binary', 'ghidra', 'radare', 'frida', ' apk', 'firmware', 'malware'],
}
const PARAR = new Set(['quero', 'queria', 'gostaria', 'preciso', 'fazer', 'criar', 'minha', 'minhas', 'meus', 'seus', 'suas', 'para', 'como', 'pelo', 'pela', 'numa', 'umas', 'mais', 'muito', 'coisa', 'coisas', 'tipo', 'algo', 'isso', 'esse', 'essa', 'tudo', 'todo', 'toda', 'ajuda', 'ajudar', 'comigo', 'sobre', 'want', 'would', 'like', 'need', 'make', 'create', 'with', 'from', 'that', 'this', 'have', 'into', 'some', 'more', 'very', 'thing', 'things', 'something', 'help', 'about', 'using', 'them', 'they', 'what', 'which', 'your', 'mine', 'just'])
// palavras curtas que dizem muito e por isso contam mesmo com 3 letras
const CURTAS = new Set(['apk', 'api', 'ctf'])

export interface ResultadoAchar {
  pack: string
  ids: string[]
}

const en = (o: Item | Pack) => o.en || {}

function pontosDeCategoria(g: string) {
  const score: Record<string, number> = {}
  for (const [c, ws] of Object.entries(SIN)) for (const w of ws) if (g.includes(semAcento(w))) score[c] = (score[c] || 0) + (PESO[c] || 1)
  const tema: Record<string, number> = {}
  for (const [k, ws] of Object.entries(TEMA_SIN)) for (const w of ws) if (g.includes(w)) tema[k] = Math.min(3, (tema[k] || 0) + 0.75)
  return { score, tema }
}

export function acharPack(objetivo: string, T: Tradutor, nivel: (m: Item) => NivelVeredito): ResultadoAchar {
  const g = ' ' + semAcento(String(objetivo || '').toLowerCase()) + ' '
  const { score, tema } = pontosDeCategoria(g)
  const raizes = [...new Set(g.split(/[^a-z0-9]+/).filter((w) => (w.length > 3 || CURTAS.has(w)) && !PARAR.has(w)).map((w) => w.slice(0, 5)))]
  const acertos = (s: string) => {
    const t = semAcento(String(s || '').toLowerCase())
    return raizes.reduce((n, w) => n + (t.includes(w) ? 1 : 0), 0)
  }
  const packs = PACKS.map((p) => {
    const mods = p.mods.flatMap((id) => itemPorId(id) ?? [])
    const c = mods.reduce((a, m) => a + m.cats.reduce((b, k) => b + (score[k] || 0), 0), 0)
    const s =
      acertos([p.name, p.goal, p.pitch, en(p).name, en(p).goal, en(p).pitch].join(' ')) * 2 +
      acertos(CATALOGO.temas[p.tema] + ' ' + (CATALOGO.en.temas?.[p.tema] || '')) * 1.5 +
      (tema[p.tema] || 0) +
      acertos(mods.map((m) => m.name + ' ' + T.nome(m)).join(' ')) +
      (c / Math.max(1, mods.length)) * 1.5
    return { p, s }
  })
    .filter((x) => x.s >= 1.5)
    .sort((a, b) => b.s - a.s)
  const pack = packs[0]?.p ?? null
  // outros itens que combinam e não estão no pack; os que não rodam no PC ou têm risco de segurança descem
  const itens = ITENS.filter((m) => (m.gh.estrelas >= LIMITE_ESTRELAS || m.kind === 'mod') && !(pack && pack.mods.includes(m.id)))
    .map((m) => {
      let s = acertos([m.name, T.nome(m), m.sub, m.what, en(m).sub, en(m).what].join(' ')) * 1.5
      for (const c of m.cats) s += (score[c] || 0) * 1.5
      const k = nivel(m)
      if (k === 'no') s -= 3
      else if (k === 'ok' || k === 'addon') s += 0.5
      if (nivelSeg(m) === 'risco') s -= 5
      return { m, s }
    })
    .filter((x) => x.s > 2)
    .sort((a, b) => b.s - a.s || b.m.gh.estrelas - a.m.gh.estrelas)
    .slice(0, pack ? 4 : 6)
  return { pack: pack ? pack.id : '', ids: itens.map((x) => x.m.id) }
}
