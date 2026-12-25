// The news entries, read from the data at build time, on the server only (site/news.md R2, R3).
import changes from '../../../../../data/changes.json'
import releaseNotes from '../../../../../data/release-notes.json'
import repo from '../../../../../catalog/repo.json'
import { ITEMS, PACKS } from '@/lib/catalog'
import { NEWS_SIZE, newsEntries, releasesOf } from '@/features/news/news'
import { NEWSLETTERS } from '@/lib/newsletter.server'

/** Every entry, newest first; the page shows the first NEWS_SIZE (R6). */
export const NEWS = newsEntries({ items: ITEMS, packs: PACKS, changes, releases: releasesOf(repo, releaseNotes), newsletters: NEWSLETTERS })

export const NEWS_PAGE = NEWS.slice(0, NEWS_SIZE)
