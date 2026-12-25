import { CreateSkillPage } from '@/features/create-skill/CreateSkillPage'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/create-skill', 'pt')

export default function Page() {
  return <CreateSkillPage />
}
