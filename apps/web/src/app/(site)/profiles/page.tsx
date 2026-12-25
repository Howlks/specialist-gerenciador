import { Profiles } from '@/features/profiles/Profiles'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/profiles', 'en')

export default function Page() {
  return <Profiles />
}
