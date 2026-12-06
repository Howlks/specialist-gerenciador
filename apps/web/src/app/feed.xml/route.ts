// The RSS feed of catalog changes, from data/changes.json, which scripts/changes.mjs keeps
// (operations/catalog-changes-feed.md R9; site/routes-and-static-export.md R3).
import changes from '../../../../../data/changes.json'
import { ITEMS } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'
import { changesFeedXml } from '@/features/files/changes-feed'
import { response } from '@/features/files/public-files'

export const dynamic = 'force-static'

export function GET() {
  const { marca } = publicConfig()
  return response(changesFeedXml(marca.url, marca.nome, changes, ITEMS.map((item) => item.id)), 'application/rss+xml; charset=utf-8')
}
