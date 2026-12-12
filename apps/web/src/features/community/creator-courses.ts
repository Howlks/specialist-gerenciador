// The courses of the catalog's creators (site/creator-courses.md): data/creator-courses.json, read again at build time
// with the core's rule against the creators of this site's catalog (R3).
import coursesData from '../../../../../data/creator-courses.json'
import { readCreatorCourses, sameChannel, type CreatorCourse } from '@specialist-agent/core/creator-courses'
import { CREATORS } from './creator-pages'

export type { CreatorCourse }

/** The courses that pass, in the file's order. */
export const CREATOR_COURSES: readonly CreatorCourse[] = readCreatorCourses(
  coursesData,
  CREATORS.map((c) => c.channel),
)

/** The courses of one channel, in the file's order (R4, R5). */
export const coursesOfChannel = (channel: string, list: readonly CreatorCourse[] = CREATOR_COURSES): CreatorCourse[] => list.filter((c) => sameChannel(c.channel, channel))
