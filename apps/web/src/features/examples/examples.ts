// The real examples (docs/specs/site/example-pages.md): static pages in apps/web/public/examples/<slug>/, made with AI for
// the site. Each one names the catalog pack it belongs to and the items of that pack that were really used to make it
// (`madeWith`); the captions say only that. The recording of each page plays in the home page's example conversation,
// and `MAKING_OF` tells how each one was made: the prompts in order, the skills and tools, and what was done outside them.
import { itemById, packById } from '@/lib/catalog'
import type { Key } from '@/lib/i18n/texts'
import type { Translator } from '@/lib/i18n/translate'

export type ExampleSlug = '3d-landing' | 'browser-game' | 'ai-images' | 'app-database'

/** A text in both languages: [Portuguese, English]. */
export type Bilingual = readonly [pt: string, en: string]

/** A step of the work as the demo window shows it: who did it (a skill, an MCP server or a tool), its name and what it did. */
export interface ExampleStep {
  by: 'skill' | 'mcp' | 'canva'
  name: string
  did: Bilingual
}

export interface Example {
  slug: ExampleSlug
  /** Catalog pack the example belongs to. */
  pack: string
  /** Items of the pack that were really used to make it; empty when the pack was not used (a related example). */
  madeWith: readonly string[]
  /** What the example is, in a few words. */
  title: Key
  /** The work as it happened, in order (the full story is in `MAKING_OF`). */
  steps: readonly ExampleStep[]
  /** How many prompts made it (`MAKING_OF[slug].prompts.length`). */
  prompts: number
  /** Day it was made (yyyy-mm-dd). */
  date: string
}

export const EXAMPLES: readonly Example[] = [
  {
    slug: '3d-landing',
    pack: 'agencia',
    madeWith: ['frontend-design', 'ui-ux-pro-max', 'emil', 'impeccable'],
    title: 'xmp.t.3d-landing',
    steps: [
      { by: 'skill', name: 'frontend-design', did: ['direção de cianotipia, tipografia e grade', 'cyanotype direction, type and grid'] },
      { by: 'skill', name: 'ui-ux-pro-max', did: ['formulário, alvos de toque e contraste', 'form, touch targets and contrast'] },
      { by: 'skill', name: 'emil-design-eng', did: ['curvas e movimento', 'easing and motion'] },
      { by: 'skill', name: 'impeccable', did: ['conceito e checagem de contraste', 'concept and contrast check'] },
      { by: 'mcp', name: 'chrome-devtools', did: ['conferido em 6 larguras, console limpo', 'checked at 6 widths, clean console'] },
    ],
    prompts: 1,
    date: '2026-12-04',
  },
  {
    slug: 'browser-game',
    pack: 'jogo',
    madeWith: ['ui-ux-pro-max', 'chrome-devtools'],
    title: 'xmp.t.browser-game',
    steps: [
      { by: 'skill', name: 'ui-ux-pro-max', did: ['menus, HUD e telas', 'menus, HUD and screens'] },
      { by: 'mcp', name: 'chrome-devtools', did: ['abriu o jogo, leu o console e jogou', 'opened the game, read the console, played'] },
    ],
    prompts: 1,
    date: '2026-12-04',
  },
  {
    slug: 'ai-images',
    pack: 'imagem',
    madeWith: [],
    title: 'xmp.t.ai-images',
    steps: [
      { by: 'canva', name: 'generate-image', did: ['4 imagens, uma por prompt', '4 images, one per prompt'] },
      { by: 'skill', name: 'frontend-design', did: ['a página do estúdio', 'the studio page'] },
      { by: 'skill', name: 'emil-design-eng', did: ['a revelação e o visualizador', 'the reveal and the viewer'] },
      { by: 'mcp', name: 'chrome-devtools', did: ['conferido em 6 larguras', 'checked at 6 widths'] },
    ],
    prompts: 5,
    date: '2026-12-04',
  },
  {
    slug: 'app-database',
    pack: 'app-banco',
    madeWith: ['frontend-design'],
    title: 'xmp.t.app-database',
    steps: [
      { by: 'skill', name: 'frontend-design', did: ['etiqueta amarela, ficha e tipografia', 'yellow tag, ticket and type'] },
      { by: 'mcp', name: 'chrome-devtools', did: ['arrastar, desfazer e banco testados', 'drag, undo and database tested'] },
    ],
    prompts: 1,
    date: '2026-12-04',
  },
]

export interface ExampleClip {
  webm: string
  mp4: string
  poster: string
  /** Size of the recording, in pixels (the box keeps this proportion before the clip loads). */
  width: number
  height: number
}

/** The recording of the page, in the page language (each language has its own, since the page's text shows in it). */
export function exampleClip(slug: ExampleSlug, lang: string): ExampleClip {
  const base = `/demo/${slug}${lang === 'en' ? '-en' : ''}`
  return { webm: `${base}.webm`, mp4: `${base}.mp4`, poster: `${base}.webp`, width: 800, height: 450 }
}

/** Anchor of the "how it was made" panel on an example page: the page opens it when the address ends with it. */
export const MAKING_OF_ANCHOR = 'how-it-was-made'

/** Address of the page; the language goes along so the page opens in the one the person is reading. */
export const exampleHref = (slug: ExampleSlug, lang?: string, anchor?: string) =>
  `/examples/${slug}/${lang ? `?lang=${lang}` : ''}${anchor ? `#${anchor}` : ''}`

export const exampleBySlug = (slug: string): Example | undefined => EXAMPLES.find((x) => x.slug === slug)

export const exampleForPack = (packId: string): Example | undefined => EXAMPLES.find((x) => x.pack === packId)

/** True when the example was made with items of its pack (otherwise the pack is only related). */
export const madeWithPack = (x: Example) => x.madeWith.length > 0

const listOf = (names: string[], lang: string) =>
  typeof Intl.ListFormat === 'function' ? new Intl.ListFormat(lang === 'en' ? 'en' : 'pt-BR', { type: 'conjunction' }).format(names) : names.join(', ')

/**
 * Who made it, honestly: the items of `madeWith` by their catalog names ("Feito no Claude Code com X e Y, deste pack"),
 * or, with none, that it was made with AI for this example without the pack. Never names the pack as the maker otherwise.
 * An item the catalog no longer has in the pack (a catalog update took it out) is left out, and with none left the
 * caption is the related one, so a catalog update never breaks the page; the test of `EXAMPLES` catches it.
 */
export function exampleCaption(x: Example, T: Translator): string {
  const pack = packById(x.pack)
  const names = x.madeWith.flatMap((id) => {
    const m = itemById(id)
    return m && pack?.mods.includes(id) ? [T.name(m)] : []
  })
  if (!names.length) return T.t('xmp.related')
  return T.t('xmp.made', { list: listOf(names, T.lang) })
}

// ---------------------------------------------------------------------------------------------------------------------
// How each example was made. Everything here is what happened on 4 December 2026, in Claude Code: the lead agent of the
// site task wrote each prompt and a Claude Code subagent made the page with the skills listed. Nothing is invented; what
// was done outside the skills, by the lead agent, is said in `outside`. The example pages read this through the static
// route /examples/making-of.json (docs/specs/site/example-pages.md R12).

export interface MakingOfPrompt {
  /** Who wrote it and who got it. */
  who: Bilingual
  /** The prompt as sent. The prompts were written in English; only local folder paths are shortened. */
  text: string
  /** What it asks, in short (page prompts). */
  summary?: Bilingual
  /** Portuguese translation, marked as such (image prompts). */
  translation?: string
  /** For an image prompt: the file on the page, the aspect ratio and the native size of the result. */
  image?: { file: string; ratio: string; size: string }
}

export interface MakingOfTool {
  /** A catalog item (its name comes from the catalog)… */
  item?: string
  /** …or a tool outside the catalog, by its own name. */
  name?: string
  /** What it did for this example. */
  did: Bilingual
}

export interface MakingOf {
  prompts: readonly MakingOfPrompt[]
  tools: readonly MakingOfTool[]
  /** What was done outside the skills and tools above, and by whom. */
  outside: readonly Bilingual[]
  /** The game's controls. */
  controls?: readonly { keys: Bilingual; does: Bilingual }[]
}

/** Said on every example page. */
export const MAKING_OF_COMMON = {
  intro: [
    'Feito no Claude Code em 4 de dezembro de 2026. O dono do site pediu exemplos reais feitos com os packs. O agente principal da tarefa (Claude, no Claude Code) escreveu o pedido de cada exemplo e o passou a um subagente, que chamou as skills, escreveu a página e a testou no Chrome. Nenhuma pessoa escreveu ou editou o código.',
    'Made in Claude Code on 4 December 2026. The site owner asked for real examples made with the packs. The lead agent of the task (Claude, in Claude Code) wrote the prompt for each example and handed it to a subagent, which called the skills, wrote the page and tested it in Chrome. No person wrote or edited the code.',
  ] as Bilingual,
  rules: [
    'O pedido manda ler antes um arquivo de regras comuns aos quatro exemplos. Em resumo: página estática em HTML, CSS e JavaScript, sem nada de fora do site (sem CDN, fonte ou imagem remota); marca fictícia, sem preço e sem logo de terceiros; textos em português e inglês; teclado, toque e "reduzir movimento"; uma versão parada sem WebGL; de 360 a 1920 px sem rolagem lateral; um modo ?autoplay=1 de 8 segundos para a gravação; chamar as skills de verdade e dizer quais foram usadas; conferir tudo no Chrome.',
    'The prompt says to read first a file of rules shared by the four examples. In short: a static page in HTML, CSS and JavaScript, with nothing from outside the site (no CDN, remote font or image); a fictional brand, no prices and no third-party logos; text in Portuguese and English; keyboard, touch and "reduce motion"; a still version without WebGL; 360 to 1920 px with no sideways scroll; an 8-second ?autoplay=1 mode for the recording; really call the skills and say which ones were used; check everything in Chrome.',
  ] as Bilingual,
  demo: [
    'Na conversa da página inicial, a parte de achar e instalar o pack mostra como o conector funciona, num PC de exemplo. Para fazer este exemplo, o pack foi escolhido pelo agente principal, com as skills já instaladas.',
    "In the home page's conversation, the part that finds and installs the pack shows how the connector works, on an example PC. For this example, the lead agent picked the pack, with the skills already installed.",
  ] as Bilingual,
  outside: [
    [
      'A barra do topo, este painel e o botão de voltar ao topo foram escritos pelo agente principal; são iguais nos quatro exemplos.',
      'The top bar, this panel and the back-to-top button were written by the lead agent; they are the same on the four examples.',
    ],
    ['A legenda do exemplo é do agente principal, que cita só o que foi usado.', "The example's caption is by the lead agent, and names only what was used."],
    ['O vídeo da página inicial foi gravado pelo agente principal no modo ?autoplay=1, com o Chrome sem janela e o ffmpeg.', 'The video on the home page was recorded by the lead agent in the ?autoplay=1 mode, with headless Chrome and ffmpeg.'],
  ] as readonly Bilingual[],
}

const LEAD_TO_SUBAGENT: Bilingual = ['Agente principal → subagente do Claude Code', 'Lead agent → Claude Code subagent']
const LEAD_TO_CANVA: Bilingual = ['Agente principal → gerador de imagens do Canva', "Lead agent → Canva's image generator"]
const THREE_COPY: Bilingual = [
  'O three.js 0.187 vem de uma cópia na pasta do site, feita pelo agente principal.',
  "three.js 0.187 comes from a copy in the site's folder, made by the lead agent.",
]

export const MAKING_OF: Readonly<Record<ExampleSlug, MakingOf>> = {
  '3d-landing': {
    prompts: [
      {
        who: LEAD_TO_SUBAGENT,
        summary: [
          'Fazer a landing page de um pequeno estúdio de design fictício: uma peça 3D em tempo real no topo (three.js), obras desenhadas em código, abordagem, processo e um formulário que não envia nada. Usar as quatro skills do pack, ter uma versão parada sem WebGL e um modo de 8 segundos para a gravação.',
          'Build the landing page of a small fictional design studio: a real-time 3D piece up top (three.js), work drawn in code, approach, process and a form that sends nothing. Use the four skills of the pack, have a still version without WebGL and an 8-second mode for the recording.',
        ],
        text: `Read the common brief first, completely, and follow it: example-common.md

Your example:
- Slug: \`3d-landing\` (folder \`apps/web/public/examples/3d-landing/\`).
- Pack: \`agencia\`, named "Sites com cara de agência" (pt) / "Agency-quality websites" (en). Its items you can use as skills, and must invoke with the Skill tool at the start and really apply: \`frontend-design:frontend-design\` (pack item "Frontend Design"), \`ui-ux-pro-max:ui-ux-pro-max\` ("UI UX Pro Max"), \`emil-design-eng\` ("Skills do Emil Kowalski") and \`impeccable:impeccable\` ("Impeccable"). Use all four if you can, and report which ones you really invoked.
- What to make: the landing page a person gets after asking their AI "Quero um site 3D com cara de agência para o meu estúdio" — a premium, agency-quality landing page for a fictional small design studio (you pick the name and the discipline: architecture, product design, spatial design, etc.). A real-time three.js hero: a sculptural object with physically based materials, environment lighting from RoomEnvironment, soft light, subtle pointer parallax and scroll-linked motion; refined typography with real hierarchy; sections such as selected work (3 to 4 projects drawn with code: WebGL, SVG or CSS, no photos), approach/services, process, and a contact block whose form sends nothing (it says plainly this is an example). No prices anywhere. Light or dark is your call; it must feel like a real studio site an award jury would respect, fast and restrained, not a template.
- Without WebGL or with reduced motion: a still, complete, beautiful hero (a static render or a crafted CSS/SVG fallback).
- Add \`?autoplay=1\`: a smooth, deterministic, looping 8-second tour for the recording (for example 3 s of the hero's 3D motion, a smooth scroll to the work section, a hover-like highlight on a project, then back), driven by requestAnimationFrame timestamps so virtual time works. Without the parameter the page behaves normally.
- The recording is 800x450, so make sure the hero reads well at that size too.

When done, deliver the report described in the common brief through SubagentHandback.`,
      },
    ],
    tools: [
      {
        item: 'frontend-design',
        did: [
          'Deu a direção de cianotipia (azul da Prússia e papel de algodão), a tipografia Figtree com JetBrains Mono, a grade assimétrica das obras, o grão, as bordas de pincel e a entrada escalonada do título.',
          "Set the cyanotype direction (Prussian blue and cotton paper), Figtree with JetBrains Mono, the asymmetric grid of the work, the grain, the brush edges and the title's staggered entrance.",
        ],
      },
      {
        item: 'ui-ux-pro-max',
        did: [
          'Buscas de sistema de design, de WebGL e de formulário. Delas vieram rótulos visíveis, erro junto ao campo com foco no primeiro erro, alvos de toque de 44 px, contraste AA, espaço reservado nas imagens e a versão sem WebGL.',
          'Design-system, WebGL and form searches. From them came visible labels, errors next to the field with focus on the first one, 44 px touch targets, AA contrast, reserved image space and the version without WebGL.',
        ],
      },
      {
        item: 'emil',
        did: [
          'Curvas de movimento próprias, a revelação das obras com clip-path, o leve encolher dos botões ao toque, hover só com mouse e o parallax suave, que pode ser interrompido.',
          'Custom easing curves, the clip-path reveal of the work, the slight press scale on buttons, hover only with a mouse and the smooth parallax, which can be interrupted.',
        ],
      },
      {
        item: 'impeccable',
        did: [
          'Conduziu o conceito (a semente sorteada caiu na cianotipia) e o contrato de direção. No fim, o detector achou dois textos com contraste abaixo de AA, que foram corrigidos.',
          'Led the concept (the drawn seed landed on cyanotype) and the direction contract. At the end, its detector found two texts with contrast below AA, which were fixed.',
        ],
      },
      {
        item: 'chrome-devtools',
        did: [
          'Abriu a página numa aba própria para conferir de 360 a 1920 px, o console, a versão sem WebGL, o inglês e o formulário.',
          'Opened the page in its own tab to check 360 to 1920 px, the console, the version without WebGL, English and the form.',
        ],
      },
    ],
    outside: [
      THREE_COPY,
      ['Os pôsteres mostrados sem WebGL foram convertidos para webp com o ffmpeg.', 'The posters shown without WebGL were converted to webp with ffmpeg.'],
      [
        'Do fluxo do Impeccable ficaram de fora a imagem de referência gerada e a revisão final por outro agente.',
        "From Impeccable's flow, the generated reference image and the final review by another agent were left out.",
      ],
    ],
  },
  'browser-game': {
    prompts: [
      {
        who: LEAD_TO_SUBAGENT,
        summary: [
          'Fazer um jogo de arcade 3D original em three.js, com modelos feitos em código: pontuação, recorde salvo, pausa, som desligado no início, teclado e toque, e um piloto automático para a gravação. Usar a skill UI UX Pro Max e o Chrome DevTools MCP, e não dizer que usou a skill de three.js do pack nem o Phaser.',
          "Make an original 3D arcade game in three.js, with models built in code: score, saved best, pause, sound off at the start, keyboard and touch, and an autopilot for the recording. Use the UI UX Pro Max skill and the Chrome DevTools MCP, and do not claim the pack's three.js skill or Phaser.",
        ],
        text: `Read the common brief first, completely, and follow it: example-common.md

Your example:
- Slug: \`browser-game\` (folder \`apps/web/public/examples/browser-game/\`).
- Pack: \`jogo\`, named "Jogo no navegador" (pt) / "Browser game" (en). The pack promises "2D games with Phaser and 3D games with Three.js, with code-built 3D models and polished menus. Claude opens the game in Chrome, reads the errors and tests it before you publish." Of its items you can really use two: the skill \`ui-ux-pro-max:ui-ux-pro-max\` (pack item "UI UX Pro Max": invoke it with the Skill tool at the start and apply it to the menus, HUD and screens) and the Chrome DevTools MCP (pack item "Chrome DevTools MCP": use it to open the game, read console errors and play-test it, as the pack says). The pack's \`threejs-game\` skill and Phaser are not available here: do not claim them. If you also use any other skill, report it separately.
- What to make: the game a person gets after asking their AI "Quero fazer um jogo 3D que rode no navegador". A polished, original 3D arcade game in three.js with code-built models (no imported assets): your idea, not a clone of a known game's name or look (for example a small craft gliding through a dusk canyon of floating monoliths collecting light shards). It must be really playable and fun for a minute: a real game loop with rising difficulty, score, best score saved in localStorage (key \`sa-example-game-best\`), game over and restart, a start screen, pause (P, and automatically when the tab is hidden), restart (R), sound OFF by default (WebAudio-synthesized effects and a toggle, M), keyboard (arrows/WASD, space) and touch (swipe or on-screen controls sized for thumbs). Juice with restraint: lighting, fog, glow, particles, a little screen shake (none with reduced motion), a readable, elegant HUD. It fills the screen under the top bar: \`height: calc(100dvh - var(--sa-bar-h))\`. Works in portrait on a phone.
- Without WebGL: a clear message and a still image made with CSS/SVG. With reduced motion: no screen shake and calmer camera, game still playable.
- Add \`?autoplay=1\`: an attract mode where a simple AI plays the game for real (also usable behind the start screen), deterministic enough to look good in an 8-second recording at 800x450 (driven by requestAnimationFrame timestamps so virtual time works; seed the randomness). The clip should show actual gameplay: movement, collecting, a near miss, the score rising.

When done, deliver the report described in the common brief through SubagentHandback.`,
      },
    ],
    tools: [
      {
        item: 'ui-ux-pro-max',
        did: [
          'Guiou menus, HUD e telas: alvos de toque de 44 px ou mais (o Giro tem 76 px), foco visível, ícones em SVG, avisos para leitor de tela, "reduzir movimento" em toda animação, o jogo parado com a aba escondida e números fáceis de ler. A primeira sugestão de estilo (pixel art em neon) foi recusada por destoar.',
          'Guided the menus, HUD and screens: touch targets of 44 px or more (Roll is 76 px), visible focus, SVG icons, screen reader announcements, "reduce motion" on every animation, the game stopped while the tab is hidden and easy-to-read numbers. Its first style suggestion (neon pixel art) was turned down as off-key.',
        ],
      },
      {
        item: 'chrome-devtools',
        did: [
          'Abriu o jogo, leu o console a cada passo, jogou com teclado e toque, simulou a aba escondida e conferiu sete larguras. Num teste, achou uma colisão do piloto automático, que foi corrigida.',
          'Opened the game, read the console at every step, played with keyboard and touch, simulated a hidden tab and checked seven widths. In one test it found an autopilot collision, which was fixed.',
        ],
      },
    ],
    outside: [
      THREE_COPY,
      [
        'Para ajustar o piloto automático, o subagente usou um gancho temporário de simulação, removido antes da entrega.',
        'To tune the autopilot, the subagent used a temporary simulation hook, removed before delivery.',
      ],
      ['O som é sintetizado no navegador; ninguém o ouviu nos testes.', 'The sound is synthesized in the browser; no one listened to it in the tests.'],
      ['O agente principal fez o jogo pausar quando este painel abre.', 'The lead agent made the game pause when this panel opens.'],
    ],
    controls: [
      { keys: ['Setas ou WASD', 'Arrows or WASD'], does: ['pilotar', 'steer'] },
      { keys: ['Espaço ou Giro', 'Space or Roll'], does: ['girar e atravessar uma pedra sem dano (recarga de 2,4 s)', 'roll through a stone unharmed (2.4 s cooldown)'] },
      { keys: ['Enter', 'Enter'], does: ['começar ou voltar', 'start or resume'] },
      { keys: ['P ou Esc', 'P or Esc'], does: ['pausar', 'pause'] },
      { keys: ['R', 'R'], does: ['recomeçar', 'restart'] },
      { keys: ['M', 'M'], does: ['ligar o som (começa desligado)', 'turn the sound on (off at the start)'] },
      { keys: ['No celular', 'On a phone'], does: ['arrastar em qualquer lugar para pilotar; botão Giro', 'drag anywhere to steer; Roll button'] },
    ],
  },
  'ai-images': {
    prompts: [
      {
        who: LEAD_TO_CANVA,
        image: { file: 'vase', ratio: '4:3', size: '2336 × 1760' },
        text: 'Editorial still life photograph of a handmade terracotta vase with dried pampas grass on a linen tablecloth, soft morning window light, warm neutral tones, shallow depth of field, no text, no logos, no people',
        translation:
          'Fotografia editorial de natureza-morta de um vaso de terracota feito à mão com capim-dos-pampas seco sobre uma toalha de linho, luz suave de janela pela manhã, tons neutros quentes, pouca profundidade de campo, sem texto, sem logotipos, sem pessoas',
      },
      {
        who: LEAD_TO_CANVA,
        image: { file: 'vase-wide', ratio: '16:9', size: '2720 × 1536' },
        text: 'Editorial still life photograph of a handmade terracotta vase with dried pampas grass on a linen tablecloth, soft morning window light casting long shadows on a warm plaster wall, warm neutral tones, shallow depth of field, no text, no logos, no people',
        translation:
          'Fotografia editorial de natureza-morta de um vaso de terracota feito à mão com capim-dos-pampas seco sobre uma toalha de linho, luz suave de janela pela manhã projetando sombras longas numa parede de reboco quente, tons neutros quentes, pouca profundidade de campo, sem texto, sem logotipos, sem pessoas',
      },
      {
        who: LEAD_TO_CANVA,
        image: { file: 'cup', ratio: '1:1', size: '2048 × 2048' },
        text: 'Close-up product photograph of a matte black hand-thrown ceramic cup with a thin wisp of steam, on a dark slate surface, moody side light, deep shadows, subtle copper reflections, 85mm lens, no text, no logos, no people',
        translation:
          'Fotografia de produto em close de uma xícara de cerâmica preta fosca, feita à mão no torno, com um fio fino de vapor, sobre uma superfície de ardósia escura, luz lateral dramática, sombras profundas, reflexos sutis de cobre, lente de 85 mm, sem texto, sem logotipos, sem pessoas',
      },
      {
        who: LEAD_TO_CANVA,
        image: { file: 'valley', ratio: '16:9', size: '2720 × 1536' },
        text: 'Wide landscape photograph of a misty pine valley at blue hour, layered mountain ridges fading into fog, a single warm-lit cabin window far away, cinematic and calm, no text, no people',
        translation:
          'Fotografia de paisagem ampla de um vale de pinheiros com névoa na hora azul, camadas de cumes de montanha sumindo na neblina, uma única janela de cabana acesa, quente, ao longe, cinematográfica e calma, sem texto, sem pessoas',
      },
      {
        who: LEAD_TO_SUBAGENT,
        summary: [
          'Montar um espaço de trabalho de um gerador de imagens fictício para mostrar as quatro imagens, com os prompts exatos e só as configurações verdadeiras. A "geração" da página é uma animação e a página diz isso; a legenda diz que o pack não foi usado.',
          'Build the workspace of a fictional image generator to show the four images, with the exact prompts and only the true settings. The page\'s "generation" is an animation and the page says so; the caption says the pack was not used.',
        ],
        text: `Read the common brief first, completely, and follow it: example-common.md

Your example:
- Slug: \`ai-images\` (folder \`apps/web/public/examples/ai-images/\`). The images are already there, in \`img/\`: four REAL images generated today by an AI model (Canva's image generator, the \`generate-image\` tool), exported unedited at native size and converted to webp: \`<name>-1600.webp\` (large), \`<name>-720.webp\` (gallery), \`<name>-32.webp\` (tiny placeholder). Do not replace, retouch or add images; do not draw fake "AI" images.
  - \`vase\` — 4:3, native 2336x1760 — prompt: "Editorial still life photograph of a handmade terracotta vase with dried pampas grass on a linen tablecloth, soft morning window light, warm neutral tones, shallow depth of field, no text, no logos, no people"
  - \`vase-wide\` — 16:9, native 2720x1536 — prompt: "Editorial still life photograph of a handmade terracotta vase with dried pampas grass on a linen tablecloth, soft morning window light casting long shadows on a warm plaster wall, warm neutral tones, shallow depth of field, no text, no logos, no people"
  - \`cup\` — 1:1, native 2048x2048 — prompt: "Close-up product photograph of a matte black hand-thrown ceramic cup with a thin wisp of steam, on a dark slate surface, moody side light, deep shadows, subtle copper reflections, 85mm lens, no text, no logos, no people"
  - \`valley\` — 16:9, native 2720x1536 — prompt: "Wide landscape photograph of a misty pine valley at blue hour, layered mountain ridges fading into fog, a single warm-lit cabin window far away, cinematic and calm, no text, no people"
  The prompts were written in English; show them exactly as written (you may add a Portuguese translation under each, marked as a translation). Date: 4 Dec 2026.
- Pack relation: this scenario's pack is \`imagem\`, "Estúdio de imagem completo" (pt) / "Complete image studio" (en), which runs image generators on the person's PC. The pack was NOT used to make these images, so the page must not present the pack as the maker. Set \`data-relation="related"\` on \`#sa-bar\` and use this caption (do not change its meaning): pt "As imagens desta página foram geradas por IA (gerador de imagens do Canva) para este exemplo. O pack Estúdio de imagem não foi usado: ele instala geradores assim no seu PC." / en "The images on this page were generated by AI (Canva's image generator) for this example. The Complete image studio pack was not used: it installs generators like this on your PC."
- What to make: a realistic, elegant image-generator workspace (your own fictional app name; dark, calm, pro-tool feel; no copied UI of a real product). Left or top: the prompt box and the settings panel — show ONLY settings that are true for these images: generator ("Canva · generate-image"), aspect ratio, native size, date. Do not invent steps, seed, sampler or model names. Center: the canvas where the selected image "resolves" (from noise/blur to sharp over about 2.5 s with a thin progress line, using the real image; for example a canvas that blends the 32 px placeholder, noise and the 1600 px image). Right or bottom: the gallery of the four results (history), each with its prompt; a viewer/lightbox with keyboard (arrows, Esc) and touch swipe, the full prompt with a copy button, and a download link to the large webp. The "Gerar" control must be honest: nothing is generated live on this page, so label it as replaying the recorded generation (for example "Ver a geração de novo" / "Replay the generation") and say near it, quietly, that the reveal is an animation of the page and the images are real AI output made for this example.
- Typography and finish must be premium: real hierarchy, restraint, smooth motion (respect reduced motion: show the final images directly), no layout shift (reserve image boxes with aspect-ratio), lazy-load the gallery images, fast.
- Add \`?autoplay=1\`: a deterministic, looping 8-second demo for the recording at 800x450: the prompt of one image types in (about 1.5 s), "replay" is pressed, the image resolves (about 2.5 s), it lands in the gallery strip, then the viewer briefly shows it larger, then loop. Drive it with requestAnimationFrame timestamps so virtual time works.
- Skills: you may invoke design skills you find useful (for example \`frontend-design:frontend-design\` or \`ui-ux-pro-max:ui-ux-pro-max\`), but they are NOT items of this scenario's pack, so they never go in the caption; list them in your report.

When done, deliver the report described in the common brief through SubagentHandback.`,
      },
    ],
    tools: [
      {
        name: 'Canva · generate-image',
        did: [
          'Gerou as quatro imagens, uma por prompt, pelo conector do Canva no Claude. O Canva não informa qual modelo usa.',
          "Made the four images, one per prompt, through Canva's connector in Claude. Canva does not say which model it uses.",
        ],
      },
      {
        item: 'frontend-design',
        did: [
          'Deu o conceito "velatura" (camadas de verniz), que virou o nome e a marca, a serifa dos prompts, a paleta contida com um só acento e o fundo pontilhado da tela.',
          'Set the "velatura" concept (layers of glaze), which became the name and the mark, the serif for the prompts, the restrained palette with a single accent and the dotted canvas well.',
        ],
      },
      {
        item: 'emil',
        did: [
          'Deu as curvas, a abertura e o fechamento do visualizador, o desfoque que vira nitidez e o limite de velocidade do deslize no celular.',
          'Set the easing, how the viewer opens and closes, the blur-to-sharp crossfade and the swipe velocity threshold on phones.',
        ],
      },
      {
        item: 'chrome-devtools',
        did: [
          'Conferiu seis larguras, o inglês, "reduzir movimento", o deslize e o teclado do visualizador e o console.',
          'Checked six widths, English, "reduce motion", the viewer\'s swipe and keyboard, and the console.',
        ],
      },
    ],
    outside: [
      ['Os prompts das imagens foram escritos pelo agente principal, em inglês.', 'The image prompts were written by the lead agent, in English.'],
      ['Cada prompt gerou uma imagem, e as quatro estão aqui: nenhuma foi escolhida entre outras.', 'Each prompt made one image, and all four are here: none was picked from a set.'],
      [
        'Três outros prompts não geraram imagem (o limite de créditos do Canva acabou) e não aparecem aqui.',
        'Three more prompts made no image (the Canva credit limit ran out) and do not appear here.',
      ],
      [
        'Cada imagem foi exportada do Canva sem retoque e convertida pelo agente principal para webp em três tamanhos (1600, 720 e 32 px), com o ffmpeg.',
        'Each image was exported from Canva without retouching and converted by the lead agent to webp in three sizes (1600, 720 and 32 px), with ffmpeg.',
      ],
      [
        'A página foi feita com skills que não são do pack Estúdio de imagem; por isso a legenda não as cita.',
        'The page was made with skills that are not in the Complete image studio pack; that is why the caption does not name them.',
      ],
    ],
  },
  'app-database': {
    prompts: [
      {
        who: LEAD_TO_SUBAGENT,
        summary: [
          'Fazer um app pequeno e completo para uma oficina fictícia: criar, editar, apagar e buscar ordens, um quadro de status com mouse, teclado e toque, painel de detalhes, resumo com prazos, desfazer e dados num banco IndexedDB do navegador. Usar a skill Frontend Design e não dizer que usou Supabase, Superpowers ou Playwright.',
          'Build a small, complete app for a fictional workshop: create, edit, delete and search orders, a status board with mouse, keyboard and touch, a detail panel, an overview with due dates, undo and data in an IndexedDB database in the browser. Use the Frontend Design skill and do not claim Supabase, Superpowers or Playwright.',
        ],
        text: `Read the common brief first, completely, and follow it: example-common.md

Your example:
- Slug: \`app-database\` (folder \`apps/web/public/examples/app-database/\`).
- Pack: \`app-banco\`, named "App completo com banco de dados" (pt) / "Full app with a database" (en). The pack promises "from the database to the screen: Supabase tables, work with a method, a polished look and the flow tested in the browser". Of its items you can really use one: the skill \`frontend-design:frontend-design\` (pack item "Frontend Design"): invoke it with the Skill tool at the start and apply it. The pack's Supabase MCP is not connected here, and Superpowers and Playwright MCP are not available: do not claim them. Be honest on the page: the data lives in a database inside the visitor's browser (IndexedDB), not on a server.
- What to make: the working app a person gets after asking their AI "Quero um app com banco de dados para controlar os pedidos da minha oficina" (or a similar small-business request you choose: a bike repair shop, a ceramics studio, a neighborhood lending library...). A real, complete small app, not a mockup: create, edit, delete and search records, a status board (columns you can move items between with the mouse, the keyboard and touch), a detail panel, a small overview with counts and due dates, empty states, validation, undo for delete, and a "Restaurar dados de exemplo / Reset sample data" action. Data persists in IndexedDB (database name starting with \`sa-example-\`). Fictional sample data with fictional first names; no money anywhere (no prices, totals, revenue): use quantities, dates, statuses, notes. Product-grade UI: dense but calm, excellent typography and alignment, keyboard shortcuts with visible hints, light and dark themes following the system, responsive down to 360 px (the board becomes a column/segmented view on a phone).
- Add \`?autoplay=1\`: a scripted, deterministic, looping 8-second demo for the recording at 800x450 (for example: a new order is typed and saved, it appears on the board, it moves to the next column, a search filters the list), driven by requestAnimationFrame timestamps so virtual time works, using an in-memory copy of the sample data so it never touches the visitor's own saved data.

When done, deliver the report described in the common brief through SubagentHandback.`,
      },
    ],
    tools: [
      {
        item: 'frontend-design',
        did: [
          'Deu a identidade, em vez de um painel genérico: a etiqueta amarela com o número em cada ordem, o painel de detalhes como ficha de conserto com picote, números e datas em fonte mono, espaçamento denso mas calmo e um só movimento bem colocado (o cartão desliza para o lugar novo).',
          'Set an identity instead of a generic dashboard: the yellow hang tag with the number on every order, the detail panel as a repair ticket with a perforated line, numbers and dates in a mono font, dense but calm spacing and one well-placed motion (the card slides to its new place).',
        ],
      },
      {
        item: 'chrome-devtools',
        did: [
          'Testou arrastar com mouse e toque, o teclado, apagar e desfazer, a validação do formulário e o salvamento no IndexedDB, além de seis larguras e o console.',
          'Tested dragging with mouse and touch, the keyboard, delete and undo, form validation and saving to IndexedDB, plus six widths and the console.',
        ],
      },
    ],
    outside: [
      [
        'Os dados ficam num banco IndexedDB no seu navegador. O Supabase MCP do pack não estava conectado, e o Superpowers e o Playwright MCP não estavam disponíveis.',
        "The data stays in an IndexedDB database in your browser. The pack's Supabase MCP was not connected, and Superpowers and the Playwright MCP were not available.",
      ],
      [
        'Depois da entrega, o agente principal mudou à mão o estilo das ordens urgentes e das observações: no lugar de uma faixa grossa num lado, uma borda fina em volta e um fundo levemente tingido.',
        'After delivery, the lead agent restyled the urgent orders and the notes by hand: instead of a thick stripe on one side, a thin border all around and a lightly tinted background.',
      ],
    ],
  },
}
