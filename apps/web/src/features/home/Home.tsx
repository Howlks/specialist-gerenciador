'use client'
// The home page, short like a commercial: the hero with the example conversation and the AIs it works with, the numbers,
// the find-your-pack field with four ready packs, the 3 steps, why trust it, the questions and the closing band.
// The catalog browse, the highlights and the community live on their own pages (docs/specs/site/home-page.md).
import Link from '@/components/SiteLink'
import { PACKS } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Section } from '@/components/Section'
import { FindBox } from '../find-pack/FindBox'
import { PackCard } from '../packs/PackCard'
import { WhyTrust } from '../security/WhyTrust'
import { AiStrip } from './AiStrip'
import { CtaBand } from './CtaBand'
import { Faq } from './Faq'
import { Hero } from './Hero'
import { Numbers } from './Numbers'
import { Steps } from './Steps'
import s from './Home.module.css'

/** How many packs the home page shows, the first ones of the catalog order. */
export const HOME_PACKS = 4

function HomePacks() {
  const T = useT()
  return (
    <Section id="homePacks" title={T.t('home.packsH')} sub={T.t('home.packsSub')} action={<Link className="link" href="/packs">{T.t('home.packsAll')}</Link>}>
      <FindBox />
      <div className={s.shelf}>
        {PACKS.slice(0, HOME_PACKS).map((p) => (
          <PackCard key={p.id} pack={p} brief />
        ))}
      </div>
    </Section>
  )
}

export function Home() {
  return (
    <div className="screen">
      <Hero />
      <AiStrip />
      <Numbers />
      <HomePacks />
      <Steps />
      <WhyTrust />
      <Faq />
      <CtaBand />
    </div>
  )
}
