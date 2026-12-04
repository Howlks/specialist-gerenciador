'use client'
// The home page: hero with the example conversation, the AIs it works with, the browse block, the 3 steps and the
// showcases (requests for the AI, one click, packs, trust, highlights, community), questions and the closing band.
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
import { AiStrip } from './AiStrip'
import { AskYourAi } from './AskYourAi'
import { Browse } from './Browse'
import { CtaBand } from './CtaBand'
import { Faq } from './Faq'
import { Hero } from './Hero'
import { Highlights } from './Highlights'
import { Steps } from './Steps'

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
      <Browse />
      <Steps />
      <WhyManager id="homeOneClick" />
      <HomePacks />
      <AskYourAi />
      <WhyTrust />
      <Highlights />
      {COMMUNITY_PACKS.length > 0 && (
        <Section id="homeCommunity" title={T.t('home.commH')} sub={T.t('home.commSub')} action={<Link className="link" href="/packs">{T.t('home.commAll')}</Link>}>
          <Community limit={4} />
        </Section>
      )}
      <SupportBanner />
      <Faq />
      <CtaBand />
    </div>
  )
}
