// The published newsletters, read at build time and only on the server: the pages get the one issue they show, so the
// text of every issue never goes into the script every page loads (site/newsletter.md).
import type { NewsletterIssue } from '@specialist-agent/core/newsletter'
import data from '../../../../catalog/newsletter.json'

/** Newest week first, as the data build writes them (operations/data-pipeline.md R25). */
// With no issue published the file is `{ "issues": [] }`, which TypeScript reads as a list of nothing.
export const NEWSLETTERS = (data as unknown as { issues: NewsletterIssue[] }).issues
