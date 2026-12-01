'use client'
// The home page: hero, the three quick cards and the showcases (app, packs, trust, mods, popular, new...).
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ITEMS, STAR_THRESHOLD, PACKS } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Section } from '@/components/Section'
import { FindCard } from '../find-pack/FindCard'
import { SupportBanner } from '../support/SupportBanner'
import { ItemCard, ItemGrid } from '../catalog/ItemCard'
import { Community } from '../community/Community'
import { PackCard } from '../packs/PackCard'
import { ThemeChips, useSelectedTheme } from '../packs/ThemeChips'
import { WhyTrust } from '../security/WhyTrust'
import { WhyManager } from '../one-click/WhyManager'
import { InstallCard } from './InstallCard'
import { quickClasses as q } from './QuickCard'
import { PCCard } from './PCCard'
import { AppBanner } from './AppBanner'
import { Hero } from './Hero'
import { Terminal } from './Terminal'

const byStars = [...ITEMS].sort((a, b) => b.gh.estrelas - a.gh.estrelas)
const MODS = byStars.filter((m) => m.kind === 'mod').slice(0, 6)
const TOP = byStars.filter((m, i, l) => l.findIndex((x) => x.repo === m.repo) === i).slice(0, 6)
const NEW_ITEMS = ITEMS.filter((m) => m.gh.estrelas >= STAR_THRESHOLD)
  .sort((a, b) => (Date.parse(String(b.gh.criado)) || 0) - (Date.parse(String(a.gh.criado)) || 0))
  .slice(0, 6)

function HomePacks() {
  const T = useT()
  const theme = useSelectedTheme()
  const list = (theme ? PACKS.filter((p) => p.tema === theme) : PACKS).slice(0, 4)
  return (
    <Section id="inicioPacks" titulo={T.t('home.packsH')} sub={T.t('home.packsSub')} acao={<Link className="link" href="/packs">{T.t('home.packsAll')}</Link>}>
      <ThemeChips />
      <ItemGrid>
        {list.map((p) => <PackCard key={p.id} pack={p} />)}
      </ItemGrid>
    </Section>
  )
}

export function Home() {
  const T = useT()
  const router = useRouter()
  const viewMods = () => {
    router.push('/explorar?tipo=mod&novos=1')
  }
  return (
    <div className="tela">
      <Hero />
      <div className={q.linha}>
        <FindCard />
        <PCCard />
        <InstallCard />
      </div>
      <AppBanner />
      <WhyManager id="inicioUmClique" />
      <HomePacks />
      <WhyTrust />
      <Section id="inicioMods" titulo={T.t('home.modsH')} sub={T.t('home.modsSub')} acao={<button type="button" className="link" onClick={viewMods}>{T.t('home.modsAll')}</button>}>
        <ItemGrid>{MODS.map((m) => <ItemCard key={m.id} item={m} />)}</ItemGrid>
      </Section>
      <Section id="inicioTopo" titulo={T.t('home.topH')} sub={T.t('home.topSub')} acao={<Link className="link" href="/explorar">{T.t('home.topAll')}</Link>}>
        <ItemGrid>{TOP.map((m) => <ItemCard key={m.id} item={m} />)}</ItemGrid>
      </Section>
      <Section id="inicioNovos" titulo={T.t('home.newH')} sub={T.t('home.newSub')}>
        <ItemGrid>{NEW_ITEMS.map((m) => <ItemCard key={m.id} item={m} />)}</ItemGrid>
      </Section>
      <Terminal />
      <Section id="inicioComunidade" titulo={T.t('home.commH')} sub={T.t('home.commSub')} acao={<Link className="link" href="/packs">{T.t('home.commAll')}</Link>}>
        <Community limite={4} />
      </Section>
      <SupportBanner />
    </div>
  )
}
