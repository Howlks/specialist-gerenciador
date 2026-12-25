'use client'
// next/link that stays in the language of the address: on /pt/explore, a link to /packs goes to /pt/packs
// (site/language.md R18). Every link between pages of the site uses it; a test refuses next/link anywhere else.
import Link from 'next/link'
import type { ComponentProps } from 'react'
import { useLocalPath } from '@/lib/i18n/site-path'

export default function SiteLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
  return <Link href={useLocalPath()(href)} {...rest} />
}