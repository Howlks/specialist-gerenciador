import type { CatalogItem } from '../../../../shared/catalog'
import { VerdictTag } from '../../components/Badges'
import { ActionsRow, Banner, Facts } from '../../components/Blocks'
import { Button, linkButtonClass } from '../../components/Button'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { Minis } from '../../components/Minis'
import { useVerdict } from '../../hooks/useVerdict'
import { useActions, useI18n, useUi } from '../../state/context'
import { AdvancedItemNotice } from '../advanced/AdvancedNotice'
import { CloudOffer } from '../pc/CloudOffer'
import { videosToShow } from '@specialist-agent/core/media'
import { Preview, Videos } from '../media/Media'
import { SecuritySection } from './SecuritySection'
import s from './Details.module.css'

/** Part of the drawer about the catalog item: what it does, numbers, security, PC, how to use and packs. */
export function CatalogDetails({ item: m, installed, manageKey }: { item: CatalogItem; installed: boolean; manageKey: string | null }) {
  const { t, tx, ptx, rel, fmtNum, level, envShort, powers, lang, lab } = useI18n()
  const a = useActions()
  const catalog = useUi((st) => st.catalog)
  const brand = useUi((st) => st.hw?.pc?.brand)
  const os = useUi((st) => st.os)
  const v = useVerdict(m)
  const g = m.gh || {}
  const list = powers(m)
  const run = tx(m, 'run')
  const note = tx(m, 'note')
  const packs = catalog.pacotes.filter((p) => p.mods.includes(m.id))
  return (
    <>
      <div>
        <h3>{t('d.about')}</h3>
        <p>
          <b>{tx(m, 'sub')}.</b> {tx(m, 'what')}
        </p>
      </div>
      <AdvancedItemNotice item={m} />
      <Preview preview={m.previa} summary={t('pv.emptyItem', lab('tipos', m.kind), tx(m, 'what'))} />
      <Videos videos={videosToShow(m.videos, lang)} />
      {list.length > 0 && (
        <div>
          <h3>{t('d.powers')}</h3>
          <ul className={s.powers}>
            {list.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      <Facts
        items={[
          [t('d.stars'), fmtNum(g.estrelas)],
          [t('d.contrib'), fmtNum(g.contribuidores)],
          [t('d.license'), g.licenca || '—'],
          [t('d.push'), g.push ? rel(g.push) : '—'],
          [t('d.level'), level(m.lvl)],
          [t('d.where2'), <span className={s.envs}>{m.env.map(envShort).join(', ')}</span>],
        ]}
      />
      <SecuritySection item={m} />
      {v && v.k !== 'addon' && (
        <div>
          <h3>{t('d.pc')}</h3>
          <VerdictTag kind={v.k} label={v.t} />
          {v.from && <p className={s.small}>{t('v.from', tx(v.from, 'name'))}</p>}
        </div>
      )}
      {v?.k === 'no' && <CloudOffer />}
      {run && (
        <div>
          <h3>{t('d.howto')}</h3>
          <p className={s.run}>{run.replace(/\{TORCH\}/g, brand === 'nvidia' && os !== 'mac' ? 'cuda' : 'cpu')}</p>
        </div>
      )}
      {note && (
        <Banner tone="warn" icon="alert">
          {note}
        </Banner>
      )}
      {packs.length > 0 && (
        <div>
          <h3>{t('d.packs')}</h3>
          <Minis items={packs.map((p) => ({ key: p.id, label: ptx(p, 'name') }))} onPick={() => a.nav('packs')} />
        </div>
      )}
      <ActionsRow>
        {!installed && (
          <>
            <Button variant="pri" onClick={() => void a.openPlan([m.id], 'app')}>
              {t('a.install')}
            </Button>
            <Button icon="check" onClick={() => void a.mark(m.id)}>
              {t('a.mark')}
            </Button>
          </>
        )}
        {installed && manageKey && <Button onClick={() => a.openEntry(manageKey)}>{t('a.manage')}</Button>}
        <ExternalLink href={'https://github.com/' + m.repo} className={linkButtonClass(undefined, false)}>
          <Icon name="gh" />
          GitHub
        </ExternalLink>
      </ActionsRow>
    </>
  )
}
