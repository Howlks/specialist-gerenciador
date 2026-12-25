// The published ecosystem reports, read at build time and only on the server (operations/ecosystem-report.md R5, R7). A
// draft never reaches the site, and a published report without its summary stops the build here.
import { publishedReports } from '@specialist-agent/core/ecosystem-report'
import data from '../../../../data/ecosystem-reports.json'

/** Newest quarter first. */
export const ECOSYSTEM_REPORTS = publishedReports(data)
