import { Profiles } from '@/features/profiles/Profiles'
import { publicConfig } from '@/lib/data.server'
import { routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().marca, '/profiles', 'Perfis', 'Perfis por tarefa para o Claude Code: o que fica ligado, o que fica guardado e quanto pesa no contexto.')

export default function Page() {
  return <Profiles />
}
