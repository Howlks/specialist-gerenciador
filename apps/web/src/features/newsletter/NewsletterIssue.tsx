'use client'
// One issue of the newsletter, /newsletter/<week> (site/newsletter.md R2, R4 to R7): the trail, the title, the blocks
// of the body each as its element, and the links to the issues around it. Every text is a text node: nothing of the
// file is read as HTML.
import Link from '@/components/SiteLink'
import { useEffect } from 'react'
import type { NewsletterBlock, NewsletterInline, NewsletterIssue } from '@specialist-agent/core/newsletter'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { issueTitle, linkTarget, titleLang, weekLabel, type IssueSummary } from '@/lib/newsletter'
import { NEWSLETTER_ROUTE, newsletterRoute } from '@/lib/seo'
import { clearOwnTitle, setOwnTitle } from '../layout/page-title'
import s from './Newsletter.module.css'

/**
 * A line of the body: text, code and links (R4, R5). An address the page does not follow shows its text. A link to this
 * site is a plain link, not the router's: a person can link to an address that is not a page (`/feed.xml`, an example
 * page), which the router would first ask for as a page, and an issue full of links would ask for each one ahead.
 */
function Inline({ parts, site }: { parts: readonly NewsletterInline[]; site: string }) {
  return parts.map((part, i) => {
    const text = part.code ? <code key={i}>{part.text}</code> : part.text
    const to = part.href ? linkTarget(part.href, site) : null
    if (!to) return text
    return 'path' in to ? (
      <a key={i} href={to.path}>
        {text}
      </a>
    ) : (
      <a key={i} href={to.href} target="_blank" rel="noopener">
        {text}
      </a>
    )
  })
}

function Block({ block, site }: { block: NewsletterBlock; site: string }) {
  if (block.type === 'heading') {
    const Heading = block.level === 2 ? 'h2' : 'h3'
    return (
      <Heading>
        <Inline parts={block.content} site={site} />
      </Heading>
    )
  }
  if (block.type === 'paragraph') {
    return (
      <p>
        <Inline parts={block.content} site={site} />
      </p>
    )
  }
  const items = block.items.map((item, i) => (
    <li key={i}>
      <Inline parts={item} site={site} />
    </li>
  ))
  return block.ordered ? <ol start={block.start}>{items}</ol> : <ul>{items}</ul>
}

interface Props {
  issue: NewsletterIssue
  /** The issue of the week before, and the one of the week after, when there is one. */
  older?: IssueSummary
  newer?: IssueSummary
}

export function NewsletterIssuePage({ issue, older, newer }: Props) {
  const T = useT()
  const site = useConfig().brand.url
  const route = newsletterRoute(issue.week)
  // The tab title in the chosen language: this page knows its titles, the script every page loads does not (R7).
  useEffect(() => {
    setOwnTitle({ route, pt: issue.title, en: issue.titleEn })
    return () => clearOwnTitle(route)
  }, [route, issue.title, issue.titleEn])
  return (
    <article className={`screen ${s.page}`}>
      <nav className={s.trail} aria-label={T.t('ip.trail')}>
        <Link href={NEWSLETTER_ROUTE}>{T.t('nav.newsletter')}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{weekLabel(T, issue.week)}</span>
      </nav>
      <header className={s.head}>
        <h1 lang={titleLang(issue, T.en)}>{issueTitle(issue, T.en)}</h1>
        {T.en && <p className="note">{T.t('nl.inPt')}</p>}
      </header>
      {/* The body is in the language it was written in: on the English screen it is marked as Portuguese (R6). */}
      <div className={s.body} lang={T.en ? 'pt-BR' : undefined}>
        {issue.blocks.map((block, i) => (
          <Block key={i} block={block} site={site} />
        ))}
      </div>
      {(older || newer) && (
        <nav className={s.more} aria-label={T.t('nl.moreAria')}>
          {older && (
            <Link href={newsletterRoute(older.week)}>
              <span className={s.dir}>{T.t('nl.older')}</span>
              <span className={s.name} lang={titleLang(older, T.en)}>
                {issueTitle(older, T.en)}
              </span>
            </Link>
          )}
          {newer && (
            <Link href={newsletterRoute(newer.week)} className={s.newer}>
              <span className={s.dir}>{T.t('nl.newer')}</span>
              <span className={s.name} lang={titleLang(newer, T.en)}>
                {issueTitle(newer, T.en)}
              </span>
            </Link>
          )}
        </nav>
      )}
    </article>
  )
}
