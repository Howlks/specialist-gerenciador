// The generated HTML of Explore (site/explore-and-filters.md R38), in a file of its own: the page counts as hydrated for
// the rest of the file after the first mount, and a server render never comes after one.
import { renderToString } from 'react-dom/server'
import { expect, it } from 'vitest'
import { Explore } from '@/features/explore/Explore'
import { Providers } from './support'

it.each([undefined, 'pt'] as const)('has every card of the list it counts, and not only the first 24 (address: %s)', (address) => {
  const html = renderToString(<Providers address={address}><Explore /></Providers>)
  const total = Number(/>(\d+) (?:projects|projetos)/.exec(html.replaceAll('<!-- -->', ''))?.[1])
  expect(total).toBeGreaterThan(48)
  expect(html.match(/<article/g)).toHaveLength(total)
  expect(html).toContain(address === 'pt' ? 'href="/pt/items/' : 'href="/items/')
})
