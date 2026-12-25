'use client'
// "Como participar" on the community page (docs/specs/site/community-hub.md R16): what each person can do, from one
// click to becoming a creator, each step a link to the page or the GitHub form that does it. Nothing is counted here.
import Link from '@/components/SiteLink'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Key } from '@/lib/i18n/texts'
import { CREATE_SKILL_ROUTE } from '@/lib/seo'
import { Icon, type IconName } from '@/components/Icon'
import { Section } from '@/components/Section'
import { TIPS } from '../drawer/CommunityTips'
import { bugUrl, claimFormUrl, suggestProjectUrl, suggestVideoUrl } from './submit'
import s from './TakePart.module.css'

interface Step {
  id: 'star' | 'report' | 'tip' | 'setup' | 'pack' | 'profile' | 'project' | 'skill' | 'claim' | 'video'
  icon: IconName
  href: string
}

/** The steps in three levels of effort; the tips step only while the tips are on. */
export function takePartLevels({ product, repository, tips }: { product: string; repository: string; tips: boolean }): { level: 'quick' | 'share' | 'build'; steps: Step[] }[] {
  return [
    {
      level: 'quick',
      steps: [
        { id: 'star', icon: 'star', href: `https://github.com/${product}` },
        { id: 'report', icon: 'eye', href: bugUrl(repository) },
        ...(tips ? [{ id: 'tip', icon: 'bulb', href: '/explore' } as const] : []),
      ],
    },
    {
      level: 'share',
      steps: [
        { id: 'setup', icon: 'share', href: '/setup' },
        { id: 'profile', icon: 'sliders', href: '/profiles#make' },
        { id: 'pack', icon: 'plug', href: '/setup' },
      ],
    },
    {
      level: 'build',
      steps: [
        { id: 'project', icon: 'search', href: suggestProjectUrl(repository) },
        { id: 'skill', icon: 'code', href: CREATE_SKILL_ROUTE },
        { id: 'claim', icon: 'shield', href: claimFormUrl(repository) },
        { id: 'video', icon: 'play', href: suggestVideoUrl(repository) },
      ],
    },
  ]
}

export function TakePart({ tips = TIPS.enabled }: { tips?: boolean }) {
  const T = useT()
  const { community, github } = useConfig()
  const levels = takePartLevels({ product: github.repo, repository: community.repository, tips })
  return (
    <Section id="hubTakePart" title={T.t('hub.partH')} sub={T.t('hub.partSub')}>
      <div className={s.levels}>
        {levels.map(({ level, steps }) => (
          <div key={level} className={s.level}>
            <h3>{T.t(`hub.part.${level}`)}</h3>
            <ul>
              {steps.map((step) => (
                <li key={step.id}>
                  <StepLink step={step} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Section>
  )
}

function StepLink({ step }: { step: Step }) {
  const T = useT()
  const outside = step.href.startsWith('https://')
  const text = (
    <>
      <Icon name={step.icon} />
      <span>
        <b>{T.t(`hub.part.${step.id}` as Key)}</b>
        <small>{T.t(`hub.part.${step.id}Sub` as Key)}</small>
        {outside && <span className="sr"> {T.t('hub.newTab')}</span>}
      </span>
    </>
  )
  if (!outside)
    return (
      <Link className={s.step} href={step.href}>
        {text}
      </Link>
    )
  return (
    <a className={s.step} href={step.href} target="_blank" rel="noopener noreferrer">
      {text}
    </a>
  )
}
