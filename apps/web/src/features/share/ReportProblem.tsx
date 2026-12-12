'use client'
// "Reportar problema" at the end of the item and pack pages (site/report-problem.md): a plain link to a new issue with the
// "Report a pack or an item" form, the page's address already filled in. No server and nothing sent from the site: the
// person writes and sends the issue on GitHub.
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Icon } from '@/components/Icon'
import { normalizeRepo } from '../community/submit'
import { shareUrl } from './ShareMenu'
import s from './ReportProblem.module.css'

/** The new issue with the report form, its title and its page field filled in (R1, R2). */
export function reportUrl(repo: string, site: string, path: string, name: string): string {
  const q = new URLSearchParams({ template: 'report.yml', title: `Report · Problema: ${name}`, pagina: shareUrl(site || 'https://specialistagent.com.br', path) })
  return `https://github.com/${normalizeRepo(repo)}/issues/new?${q}`
}

export function ReportProblem({ kind, path, name }: { kind: 'item' | 'pack'; path: string; name: string }) {
  const T = useT()
  const { marca, comunidade } = useConfig()
  return (
    <p className={s.report}>
      <span>{T.t(kind === 'item' ? 'report.item' : 'report.pack')}</span>
      <a className={s.link} href={reportUrl(comunidade.repositorio, marca.url, path, name)} target="_blank" rel="noopener noreferrer">
        <Icon name="github" />
        {T.t('report.link')}
        <span className="sr"> {T.t('report.newTab')}</span>
      </a>
    </p>
  )
}
