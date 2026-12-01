import type { CatalogItem } from '../../../../shared/catalog'
import { linkButtonClass } from '../../components/Button'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { SecurityBadge } from '../../components/SecurityBadge'
import { SECURITY_TONE, securityLevel, siteUrl } from '../../lib/catalog'
import { cx } from '../../lib/format'
import { useI18n, useUi } from '../../state/context'
import s from './Details.module.css'

const TONE_CLASS = { ok: s.ok, stale: s.stale, dead: s.dead }

/** O que a verificação semanal de segurança achou no item. */
export function SecuritySection({ item: m }: { item: CatalogItem }) {
  const { t, tl, en, relDay } = useI18n()
  const catalog = useUi((st) => st.catalog)
  // O alerta de projeto novo e o ponto de popular usam o limite de estrelas do catálogo.
  const limite = catalog?.limiteEstrelas ?? 500
  const sg = m.seg
  const n = securityLevel(m)
  if (!sg || !n) return null
  const signals = sg.achados.filter((x) => x.nivel !== 'info')
  const info = sg.achados.filter((x) => x.nivel === 'info')
  const finding = (x: (typeof sg.achados)[number], i: number) => (
    <div key={x.id + i} className={cx(s.finding, x.nivel === 'risco' && s.risco, x.nivel === 'info' && s.info)}>
      <Icon name={x.nivel === 'info' ? 'info' : 'alert'} />
      <span>
        {tl('sega.' + x.id, limite)}
        {x.arquivo && (
          <>
            {' '}
            <code>{x.arquivo}</code>
          </>
        )}
      </span>
    </div>
  )
  const note = sg.revisado && ((en && sg.revisado.notaEn) || sg.revisado.nota)
  return (
    <div>
      <h3>{t('seg.title')}</h3>
      <div className={cx(s.seg, TONE_CLASS[SECURITY_TONE[n]])}>
        <div className={s.segTop}>
          <SecurityBadge item={m} />
          <span className={s.small}>{t('seg.when', sg.verificadoEm ? relDay(sg.verificadoEm) : '—')}</span>
        </div>
        <div className={s.segGrid}>
          {sg.checks.map((c) => (
            <div key={c.id} className={s.check}>
              {c.ok === true ? (
                <span className={s.yes}>
                  <Icon name="check" />
                </span>
              ) : c.ok === false ? (
                <span className={s.no}>
                  <Icon name="x" />
                </span>
              ) : (
                <span className={s.unknown}>—</span>
              )}
              <span>{tl('segc.' + c.id, limite)}</span>
            </div>
          ))}
        </div>
        {signals.map(finding)}
        {info.length > 0 && (
          <div className={s.goodToKnow}>
            <span>{t('seg.goodToKnow')}</span>
            {info.map(finding)}
          </div>
        )}
        {note && (
          <div className={s.review}>
            <b>{t('seg.revisado')}</b> {note}
          </div>
        )}
        <div>
          <ExternalLink href={siteUrl(catalog) + (en ? '/security' : '/seguranca')} className={linkButtonClass('ghost')}>
            {t('seg.how')}
          </ExternalLink>
        </div>
      </div>
    </div>
  )
}
