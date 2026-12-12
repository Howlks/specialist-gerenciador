// The pack page's tabs (site/pack-page.md): which tabs a pack has, the open tab in ?tab=, the courses that cite the
// pack and the community variations of it.
import publicCourses from '../../../../../catalog/courses.json'
import type { Pack } from '@/lib/catalog'
import type { CommunityPack } from '../community/data'

export const PACK_TABS = ['install', 'mode', 'security', 'learn', 'community', 'help'] as const
export type PackTab = (typeof PACK_TABS)[number]

interface CourseTexts {
  titulo?: string
  subtitulo?: string
  nivel?: string
}

/** A course from the public `catalog/courses.json`, with what the "Aprender" tab shows. */
export interface PackCourse extends Required<CourseTexts> {
  id: string
  status: string
  en?: CourseTexts
  packs: string[]
}

type Raw = Record<string, unknown>
const obj = (x: unknown): Raw => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Raw) : {})
const txt = (x: unknown) => (typeof x === 'string' ? x.trim() : '')

/** The public courses, each with its `packs` (empty when the course cites none). A course with no title is dropped. */
export function readCourses(raw: unknown): PackCourse[] {
  const list = Array.isArray(obj(raw).cursos) ? (obj(raw).cursos as unknown[]) : []
  return list.flatMap((x) => {
    const c = obj(x)
    const en = obj(c.en)
    if (!txt(c.id) || !txt(c.titulo)) return []
    const packs = Array.isArray(c.packs) ? c.packs.filter((p): p is string => typeof p === 'string') : []
    return [{ id: txt(c.id), status: txt(c.status), titulo: txt(c.titulo), subtitulo: txt(c.subtitulo), nivel: txt(c.nivel), en: { titulo: txt(en.titulo), subtitulo: txt(en.subtitulo), nivel: txt(en.nivel) }, packs }]
  })
}

export const COURSES = readCourses(publicCourses)

/** The open courses that cite the pack in `packs[]`; a course not open yet does not show, since only /support may announce what is not open (R4, site/support.md R4). */
export const packCourses = (packId: string, courses: readonly PackCourse[] = COURSES): PackCourse[] => courses.filter((c) => c.status === 'aberto' && c.packs.includes(packId))

/** The most community variations the "Comunidade" tab shows (R6). */
export const MAX_VARIATIONS = 6

/** Approved community packs that contain every item of the pack, newest first by `criadoEm`, up to 6 (R6). */
export function communityVariations(pack: Pick<Pack, 'mods'>, list: readonly CommunityPack[], max = MAX_VARIATIONS): CommunityPack[] {
  if (!pack.mods.length) return []
  return list
    .filter((p) => pack.mods.every((id) => p.itens.includes(id)))
    .map((p, i) => ({ p, i }))
    .sort((a, b) => b.p.criadoEm.localeCompare(a.p.criadoEm) || a.i - b.i)
    .slice(0, max)
    .map((x) => x.p)
}

/** The tabs with content, in order: "Instalar" and "Segurança" always; "Modo" with a profile for the theme; "Aprender" with a video or a course; "Comunidade" with a community variation; "Ajuda" with `help.url` (R2 to R7, R13). */
export function packTabs({ videos, courses, helpUrl, community, mode = false }: { videos: number; courses: number; helpUrl: string; community: number; mode?: boolean }): PackTab[] {
  return PACK_TABS.filter((t) => (t === 'mode' ? mode : t === 'learn' ? videos + courses > 0 : t === 'help' ? !!helpUrl : t === 'community' ? community > 0 : true))
}

/** The tab in `?tab=` when the pack has it; otherwise "Instalar" (R8). */
export function tabFromUrl(search: string, tabs: readonly PackTab[]): PackTab {
  const wanted = new URLSearchParams(search).get('tab') || ''
  return tabs.find((t) => t === wanted) ?? 'install'
}

/** Keeps the open tab in the address with replaceState and the other parameters; "Instalar" removes `tab` (R8). */
export function writeTabUrl(tab: PackTab) {
  try {
    const u = new URL(location.href)
    if (tab === 'install') u.searchParams.delete('tab')
    else u.searchParams.set('tab', tab)
    const next = u.pathname + u.search + u.hash
    if (next !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', next)
  } catch {
    // no history: the tab only applies on this screen
  }
}
