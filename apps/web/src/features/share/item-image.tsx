// The share image of an item page (site/share.md R6 to R8): 1200 by 630, drawn by next/og at build time from the catalog,
// in Portuguese (the page's HTML is in English; the image keeps its Portuguese, R7), with the brand fonts and the dark colors of the default image (/og.png).
// The layout is plain flex boxes: next/og (satori) reads only inline styles and needs `display: flex` on every box with
// more than one child.
import type { Item } from '@/lib/catalog'
import { createTranslator } from '@/lib/i18n/translate'
import { COVER_SIZE, type ImagePage } from '@/lib/seo'
import { KIND_ICON, iconSvg, type IconName } from '@/components/Icon'

/** The same size as the covers and /og.png (site/pack-cover.md R1). */
export const ITEM_IMAGE_SIZE = COVER_SIZE

/** The dark brand colors (packages/brand/tokens.css). */
/** The width of the text column, left of the icon. */
const NAME_WIDTH = 740

const C = { bg: '#121417', ink: '#e8eaed', text: '#c3c8ce', muted: '#9aa1a9', line: '#3a4047', copper: '#e8894a', soft: '#3b2616' } as const

/** Cuts a text at the last space before `max` characters, drops the trailing punctuation and adds an ellipsis. */
export function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, '')}…`
}

export interface ItemImageText {
  kind: string
  name: string
  /** Pixels: smaller for a longer name, so it fits in two lines, and for a longer word, so it fits in the 740 pixels. */
  nameSize: number
  what: string
  repo: string
}

/** What the image says: the kind, the name, what it does (up to 120 characters) and the repository (R7). */
export function itemImageText(item: Item): ItemImageText {
  const T = createTranslator('pt', 0)
  const name = clip(T.name(item), 40)
  // Unbounded's letters are about 0.8 of the size wide.
  const longest = Math.max(...name.split(' ').map((w) => w.length))
  return {
    kind: T.kindL(item.kind),
    name,
    nameSize: Math.min(name.length <= 14 ? 96 : name.length <= 24 ? 80 : 64, Math.floor(NAME_WIDTH / (0.8 * longest))),
    what: clip(item.what || item.sub || '', 120),
    repo: item.repo,
  }
}

const svgData = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`

/** The drawing: the brand at the top, the name and what it does at the left, the kind's icon at the right (R7). */
export function ItemImage({ item, logo }: { item: Item; logo: string }) {
  const x = itemImageText(item)
  return <Drawing logo={logo} name={x.name} nameSize={x.nameSize} what={x.what} pills={[x.kind, x.repo]} icon={KIND_ICON[item.kind] || 'spark'} />
}

/** The pages people pass on: what the image says, in Portuguese like the items' (R10). */
const PAGES: Readonly<Record<ImagePage, { name: string; nameSize: number; what: string; pills: string[]; icon: IconName }>> = {
  pack: { name: 'Um setup para você', nameSize: 72, what: 'Veja cada item, com o resultado da análise. Instale, copie ou faça o seu a partir dele.', pills: ['setup', 'compartilhado'], icon: 'share' },
  setup: { name: 'Meu setup', nameSize: 84, what: 'Monte o setup da sua IA, confira no seu PC e mande para alguém com um link.', pills: ['skills', 'plugins', 'MCPs'], icon: 'sliders' },
  community: { name: 'Comunidade', nameSize: 76, what: 'Packs, perfis e dicas de quem usa. Veja como participar.', pills: ['packs', 'perfis', 'dicas'], icon: 'people' },
  profiles: { name: 'Perfis por tarefa', nameSize: 72, what: 'O que fica ligado, o que fica guardado e quanto pesa no contexto.', pills: ['web', 'vídeo', 'jogos', 'dados'], icon: 'sliders' },
  creators: { name: 'Criadores', nameSize: 84, what: 'Quem mostra os projetos em vídeo e quem faz o Specialist Agent crescer.', pills: ['vídeos', 'contribuições'], icon: 'play' },
}

export function PageImage({ page, logo }: { page: ImagePage; logo: string }) {
  return <Drawing logo={logo} {...PAGES[page]} />
}

/** The one layout of every drawn share image. The first pill is the strong one. */
function Drawing({ logo, name, nameSize, what, pills, icon }: { logo: string; name: string; nameSize: number; what: string; pills: string[]; icon: IconName }) {
  const pill = { display: 'flex', alignItems: 'center', height: 52, padding: '0 22px', border: `2px solid ${C.line}`, borderRadius: 999, fontFamily: 'JetBrains Mono', fontSize: 24, color: C.ink }
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', padding: '64px 80px', background: C.bg, backgroundImage: `radial-gradient(circle at 88% 50%, ${C.soft} 0%, ${C.bg} 42%)`, color: C.ink, fontFamily: 'Figtree' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <img src={svgData(logo)} width={44} height={44} alt="" />
        <div style={{ display: 'flex', fontFamily: 'Unbounded', fontSize: 30 }}>
          <span>Specialist</span>
          <span style={{ color: C.copper, marginLeft: 10 }}>Agent</span>
        </div>
      </div>
      <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', width: NAME_WIDTH }}>
          <div style={{ display: 'flex', fontFamily: 'Unbounded', fontSize: nameSize, lineHeight: 1.05, letterSpacing: -1 }}>{name}</div>
          {what && <div style={{ display: 'flex', marginTop: 24, fontSize: 32, lineHeight: 1.35, color: C.text }}>{what}</div>}
          <div style={{ display: 'flex', gap: 14, marginTop: 34 }}>
            {pills.map((p, i) => (
              <div key={p} style={i ? { ...pill, color: C.muted } : pill}>{p}</div>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 232, height: 232, borderRadius: 52, background: C.soft, border: `2px solid ${C.copper}` }}>
          <img src={svgData(iconSvg(icon, C.copper))} width={128} height={128} alt="" />
        </div>
      </div>
      <div style={{ display: 'flex', fontFamily: 'JetBrains Mono', fontSize: 22, color: C.muted }}>specialistagent.com.br</div>
    </div>
  )
}
