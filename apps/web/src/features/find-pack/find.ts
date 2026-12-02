// "Ache o seu pack": picks only among the catalog's packs and projects, by words, in the browser.
// No AI, no cost and nothing sent. Words in Portuguese and in English.
import { CATALOG, ITEMS, STAR_THRESHOLD, PACKS, itemById, type Item, type Pack } from '@/lib/catalog'
import { withoutAccents } from '@/lib/format'
import type { Translator } from '@/lib/i18n/translate'
import { securityLevel } from '../security/security'
import type { VerdictLevel } from '../my-pc/verdict'

// maps words to item categories
const SYNONYMS: Record<string, string[]> = {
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
const WEIGHT: Record<string, number> = { dub: 2.5, legenda: 2, avatar: 2, musica: 2, jogos: 2, pixel: 3, local: 2, auto: 2, docs: 2, voz: 1.5, img: 1.5, anim: 1.5, mods: 1.5 }
// words that pull in a pack's theme; a new theme also matches by its own name
const THEME_SYNONYMS: Record<string, string[]> = {
  jogos: ['jogo', 'game', 'roblox', 'unity', 'unreal', 'godot', 'phaser', 'sprite', ' 3d', 'personagem', ' rpg', 'character'],
  design: ['site', 'landing', 'pagina', 'design', 'bonit', 'animad', 'interface', 'loja', 'website', 'web page', ' app ', 'tela', 'screen', 'beautiful'],
  midia: ['video', 'voz', 'dubl', 'legenda', 'podcast', 'shorts', 'reels', 'musica', 'clipe', 'imagem', 'foto', 'avatar', 'narr', 'voice', ' dub', 'subtitl', 'music', 'image', 'photo', 'youtube', 'canal', 'channel'],
  dev: ['codigo', 'programa', ' dev', ' bug', 'teste', 'refator', ' code', 'coding', 'debug', ' test'],
  terminal: ['terminal', ' mod ', ' mods', 'skin', 'barra', 'statusline', 'status bar', 'token', 'painel', 'dashboard'],
  local: ['gratis', 'local', 'offline', 'privacidade', 'sem internet', 'ollama', 'automa', 'n8n', ' free', 'private', 'privacy', 'no internet', 'sem pagar'],
  reversa: ['engenharia reversa', 'reverse engineer', 'reversa', 'descompil', 'decompil', 'disassembl', 'desmont', 'binario', 'binary', 'ghidra', 'radare', 'frida', ' apk', 'firmware', 'malware'],
}
const STOP_WORDS = new Set(['quero', 'queria', 'gostaria', 'preciso', 'fazer', 'criar', 'minha', 'minhas', 'meus', 'seus', 'suas', 'para', 'como', 'pelo', 'pela', 'numa', 'umas', 'mais', 'muito', 'coisa', 'coisas', 'tipo', 'algo', 'isso', 'esse', 'essa', 'tudo', 'todo', 'toda', 'ajuda', 'ajudar', 'comigo', 'sobre', 'want', 'would', 'like', 'need', 'make', 'create', 'with', 'from', 'that', 'this', 'have', 'into', 'some', 'more', 'very', 'thing', 'things', 'something', 'help', 'about', 'using', 'them', 'they', 'what', 'which', 'your', 'mine', 'just'])
// short words that say a lot and so count even with 3 letters
const SHORT_WORDS = new Set(['apk', 'api', 'ctf'])

export interface FindResult {
  pack: string
  ids: string[]
}

const en = (o: Item | Pack) => o.en || {}

function categoryPoints(g: string) {
  const score: Record<string, number> = {}
  for (const [c, ws] of Object.entries(SYNONYMS)) for (const w of ws) if (g.includes(withoutAccents(w))) score[c] = (score[c] || 0) + (WEIGHT[c] || 1)
  const tema: Record<string, number> = {}
  for (const [k, ws] of Object.entries(THEME_SYNONYMS)) for (const w of ws) if (g.includes(w)) tema[k] = Math.min(3, (tema[k] || 0) + 0.75)
  return { score, tema }
}

export function findPack(goal: string, T: Translator, level: (m: Item) => VerdictLevel): FindResult {
  const g = ' ' + withoutAccents(String(goal || '').toLowerCase()) + ' '
  const { score, tema } = categoryPoints(g)
  const stems = [...new Set(g.split(/[^a-z0-9]+/).filter((w) => (w.length > 3 || SHORT_WORDS.has(w)) && !STOP_WORDS.has(w)).map((w) => w.slice(0, 5)))]
  const hits = (s: string) => {
    const t = withoutAccents(String(s || '').toLowerCase())
    return stems.reduce((n, w) => n + (t.includes(w) ? 1 : 0), 0)
  }
  const packs = PACKS.map((p) => {
    const mods = p.mods.flatMap((id) => itemById(id) ?? [])
    const c = mods.reduce((a, m) => a + m.cats.reduce((b, k) => b + (score[k] || 0), 0), 0)
    const s =
      hits([p.name, p.goal, p.pitch, en(p).name, en(p).goal, en(p).pitch].join(' ')) * 2 +
      hits(CATALOG.temas[p.tema] + ' ' + (CATALOG.en.temas?.[p.tema] || '')) * 1.5 +
      (tema[p.tema] || 0) +
      hits(mods.map((m) => m.name + ' ' + T.nome(m)).join(' ')) +
      (c / Math.max(1, mods.length)) * 1.5
    return { p, s }
  })
    .filter((x) => x.s >= 1.5)
    .sort((a, b) => b.s - a.s)
  const pack = packs[0]?.p ?? null
  // other items that fit and are not in the pack; the ones that do not run on the PC or have a security risk go down
  const items = ITEMS.filter((m) => (m.gh.estrelas >= STAR_THRESHOLD || m.kind === 'mod') && !(pack && pack.mods.includes(m.id)))
    .map((m) => {
      let s = hits([m.name, T.nome(m), m.sub, m.what, en(m).sub, en(m).what].join(' ')) * 1.5
      for (const c of m.cats) s += (score[c] || 0) * 1.5
      const k = level(m)
      if (k === 'no') s -= 3
      else if (k === 'ok' || k === 'addon') s += 0.5
      if (securityLevel(m) === 'risco') s -= 5
      return { m, s }
    })
    .filter((x) => x.s > 2)
    .sort((a, b) => b.s - a.s || b.m.gh.estrelas - a.m.gh.estrelas)
    .slice(0, pack ? 4 : 6)
  return { pack: pack ? pack.id : '', ids: items.map((x) => x.m.id) }
}
