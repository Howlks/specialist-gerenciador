// How each example page was made (the prompts, skills, tools and what was done outside them), read by the shared shell of
// the example pages (apps/web/public/examples/shared/example.js) for its "Como foi feito" panel.
import { response } from '@/features/files/public-files'
import { makingOfFeed } from '@/features/examples/making-of-feed'

export const dynamic = 'force-static'

export function GET() {
  return response(JSON.stringify(makingOfFeed()) + '\n', 'application/json; charset=utf-8')
}
