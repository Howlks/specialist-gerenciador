import { CreateSkillPage } from '@/features/create-skill/CreateSkillPage'
import { publicConfig } from '@/lib/data.server'
import { CREATE_SKILL_ROUTE, pageTitle, routeMetadata } from '@/lib/seo'

// The questions, the preview and the steps to the catalog all run in the browser (site/create-skill-page.md).
export const metadata = routeMetadata(publicConfig().marca, CREATE_SKILL_ROUTE, pageTitle('cs.title'))

export default function Page() {
  return <CreateSkillPage />
}