'use client'
import { useT } from '@/lib/i18n/LanguageProvider'
import { legalLink } from '@/lib/pages'
import { Icon, type IconName } from '@/components/Icon'
import { Section } from '@/components/Section'
import s from './WhyTrust.module.css'

const POINTS: [string, IconName][] = [['1', 'shield'], ['2', 'eye'], ['3', 'code'], ['4', 'scale']]

export function WhyTrust() {
  const T = useT()
  return (
    <Section id="confiar" title={T.t('trust.h')} sub={T.t('trust.sub')} action={<a className="link" href={legalLink('security', T.lang)}>{T.t('trust.link')}</a>}>
      <ul className={s.grade}>
        {POINTS.map(([n, icon]) => (
          <li key={n}>
            <Icon name={icon} />
            <b>{T.t(`trust.${n}T` as 'trust.1T')}</b>
            <span>{T.t(`trust.${n}D` as 'trust.1D')}</span>
          </li>
        ))}
      </ul>
    </Section>
  )
}
