// The report of one item, /pt/security/<id> and /security/<id> (site/security-and-seals.md R20 to R23): what the analysis
// read (the full commit, the number of files and their hash) and its findings by layer, in the language of the route.
import type { Metadata } from 'next'
import { securityLayers } from '@specialist-agent/core/security-layers'
import type { Item, SecurityFinding } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'
import type { Language } from '@/lib/i18n/detect'
import { createTranslator, type Translator } from '@/lib/i18n/translate'
import { PAGES, reportLink } from '@/lib/pages'
import { LegalShell } from '../legal/LegalShell'
import legal from '../legal/LegalLayout.module.css'
import { FindingList } from './FindingList'
import { labelOf, reviewNote, securityDate, securityLevel, summaryKey } from './security'
import s from './SecurityReport.module.css'

const COMMIT = /^[0-9a-f]{40}$/
const SHA256 = /^[0-9a-f]{64}$/
const REPO = /^[\w.-]+\/[\w.-]+$/

export function reportMetadata(item: Item, lang: Language): Metadata {
  const T = createTranslator(lang)
  const marca = publicConfig().marca
  const url = String(marca.url || '').replace(/\/$/, '')
  const name = T.name(item)
  return {
    title: `${T.t('seg.rep.title', { n: name })} · ${marca.nome}`,
    description: T.t('seg.rep.desc', { n: name }),
    alternates: url
      ? { canonical: `${url}${reportLink(item.id, lang)}`, languages: { 'pt-BR': `${url}${reportLink(item.id, 'pt')}`, en: `${url}${reportLink(item.id, 'en')}`, 'x-default': `${url}${reportLink(item.id, 'pt')}` } }
      : undefined,
    icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' }, apple: '/apple-touch-icon.png' },
  }
}

/** The summary, the label as text (it has no tooltip here) and the curation note (R21). */
function Summary({ item, T }: { item: Item; T: Translator }) {
  const level = securityLevel(item)
  const d = securityDate(item, T)
  const label = labelOf(item)
  const note = reviewNote(item, T)
  return (
    <>
      {level && (
        <p>
          <b>{T.t(`seg.b.${level}`)}.</b> {T.t(summaryKey(item) || `seg.sum.${level}`)}
          {d && ` ${T.t('seg.when', { d })}`}
        </p>
      )}
      {label && label !== 'risco' && (
        <p data-label={label}>
          <b>{T.t(`seg.label.${label}` as 'seg.label.fixado')}.</b> {T.t(`seg.labelTip.${label}` as 'seg.labelTip.fixado')}
        </p>
      )}
      {note && (
        <p>
          <b>{T.t('seg.revH')}.</b> {note}
        </p>
      )}
    </>
  )
}

/** The full commit with its link, the files read and their hash; each only when the catalog has it (R21). */
function Analyzed({ item, T }: { item: Item; T: Translator }) {
  const seg = item.seg as { commit?: unknown; arquivos?: unknown; arquivosSha256?: unknown }
  const commit = typeof seg.commit === 'string' && COMMIT.test(seg.commit) ? seg.commit : ''
  const files = typeof seg.arquivos === 'number' && Number.isInteger(seg.arquivos) && seg.arquivos >= 0 ? seg.arquivos : null
  const hash = typeof seg.arquivosSha256 === 'string' && SHA256.test(seg.arquivosSha256) ? seg.arquivosSha256 : ''
  if (!commit) return <p className={s.facts}>{T.t('seg.rep.noCommit')}</p>
  return (
    <dl className={s.facts}>
      <dt>{T.t('seg.rep.commit')}</dt>
      <dd>{REPO.test(item.repo) ? <a href={`https://github.com/${item.repo}/tree/${commit}`}><code>{commit}</code></a> : <code>{commit}</code>}</dd>
      {files != null && (
        <>
          <dt>{T.t('seg.rep.files')}</dt>
          <dd>{new Intl.NumberFormat(T.en ? 'en' : 'pt-BR').format(files)}</dd>
        </>
      )}
      {hash && (
        <>
          <dt>{T.t('seg.rep.hash')}</dt>
          <dd>
            <code>{hash}</code>
            <span className={s.note}>{T.t('seg.rep.hashD')}</span>
          </dd>
        </>
      )}
    </dl>
  )
}

/** The layers of the core, each checked or not, with its findings or "Nenhum aviso" (R22, R23). */
function Layers({ item, T }: { item: Item; T: Translator }) {
  const layers = securityLayers<SecurityFinding>(item)
  if (!layers) return null
  return (
    <section aria-labelledby="layers">
      <h2 id="layers" className={s.h2}>
        {T.t('seg.rep.layersH')}
      </h2>
      {layers.map((l) => (
        <section key={l.id} className={s.layer} data-layer={l.id} data-read={String(l.read)} aria-labelledby={`layer-${l.id}`}>
          <h3 id={`layer-${l.id}`} className={s.h3}>
            {T.t(`seg.rep.l.${l.id}`)}
          </h3>
          <p className={s.state}>
            <b className={l.read ? s.read : s.notRead}>{T.t(l.read ? 'seg.rep.read' : 'seg.rep.notRead')}</b> {T.t(`seg.rep.ld.${l.id}`)}
          </p>
          {l.findings.length > 0 ? <FindingList list={l.findings} T={T} /> : l.read && <p className={s.empty}>{T.t('seg.rep.empty')}</p>}
        </section>
      ))}
    </section>
  )
}

export function SecurityReport({ item, lang }: { item: Item; lang: Language }) {
  const T = createTranslator(lang)
  const other: Language = lang === 'en' ? 'pt' : 'en'
  return (
    <LegalShell lang={lang} otherHref={reportLink(item.id, other)} brand={publicConfig().marca.nome}>
      <h1 className={legal.title}>{T.t('seg.rep.title', { n: T.name(item) })}</h1>
      <div className={s.report}>
        {item.seg ? (
          <>
            <Summary item={item} T={T} />
            <Analyzed item={item} T={T} />
            <Layers item={item} T={T} />
          </>
        ) : (
          <p>{T.t('seg.rep.none')}</p>
        )}
        <p className={s.links}>
          <a href={`/items/${item.id}${lang === 'en' ? '?lang=en' : ''}`}>{T.t('seg.rep.back')}</a>
          <a href={`/${PAGES.security[lang]}`}>{T.t('seg.link')}</a>
        </p>
      </div>
    </LegalShell>
  )
}
