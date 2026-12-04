'use client'
// The home page: hero with "find your pack", the AIs it works with, the two quick cards and the showcases
// (app, requests for the AI, packs, trust, highlights, terminal, community, questions).
import Link from 'next/link'
import { PACKS } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Section } from '@/components/Section'
import { SupportBanner } from '../support/SupportBanner'
import { ItemGrid } from '../catalog/ItemCard'
import { Community } from '../community/Community'
import { COMMUNITY_PACKS } from '../community/data'
import { PackCard } from '../packs/PackCard'
import { ThemeChips, useSelectedTheme } from '../packs/ThemeChips'
import { WhyTrust } from '../security/WhyTrust'
import { WhyManager } from '../one-click/WhyManager'
import { InstallCard } from './InstallCard'
import { quickClasses as q } from './QuickCard'
import { PCCard } from './PCCard'
import { AiStrip } from './AiStrip'
import { AppBanner } from './AppBanner'
import { AskYourAi } from './AskYourAi'
import { Faq } from './Faq'
import { Hero } from './Hero'
import { Highlights } from './Highlights'
import { Terminal } from './Terminal'

function HomePacks() {
  const T = useT()
  const theme = useSelectedTheme()
  const list = (theme ? PACKS.filter((p) => p.tema === theme) : PACKS).slice(0, 4)
  return (
    <Section id="homePacks" title={T.t('home.packsH')} sub={T.t('home.packsSub')} action={<Link className="link" href="/packs">{T.t('home.packsAll')}</Link>}>
      <ThemeChips />
      <ItemGrid>
        {list.map((p) => <PackCard key={p.id} pack={p} />)}
      </ItemGrid>
    </Section>
  )
}

export function Home() {
  const T = useT()
  return (
    <div className="screen">
      <Hero />
      <AiStrip />
      <div className={q.linha}>
        <PCCard />
        <InstallCard />
      </div>
      <AppBanner />
      <AskYourAi />
      <WhyManager id="homeOneClick" />
      <HomePacks />
      <WhyTrust />
      <Highlights />
      <Terminal />
      {COMMUNITY_PACKS.length > 0 && (
        <Section id="homeCommunity" title={T.t('home.commH')} sub={T.t('home.commSub')} action={<Link className="link" href="/packs">{T.t('home.commAll')}</Link>}>
          <Community limit={4} />
        </Section>
      )}
      <Faq />
      <SupportBanner />
    </div>
  )
}
