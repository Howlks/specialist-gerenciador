import { Profiles } from '@/features/profiles/Profiles'
import { publicConfig } from '@/lib/data.server'
import { pageTitle, routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().marca, '/profiles', pageTitle('title.profiles'), 'Profiles by task for Claude Code: what stays enabled, what stays stashed and how much it weighs in the context.')

export default function Page() {
  return <Profiles />
}
