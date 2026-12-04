// The clip of each scenario of the hero's example conversation. To use a real recording, put the files in
// apps/web/public/demo/ and change the paths here: webm first, mp4 as the fallback, a poster image, at most 600 KB each.
// The clips are illustrations of the kind of result, made for the page; the caption says so (`demo.capNote`).
import type { ScenarioId } from './scenarios'

export interface DemoClip {
  webm: string
  mp4: string
  poster: string
  /** Size of the video, in pixels (the box keeps this proportion before the clip loads). */
  width: number
  height: number
}

export const DEMO_MEDIA: Record<ScenarioId, DemoClip> = {
  'site-3d': { webm: '/demo/site-3d.webm', mp4: '/demo/site-3d.mp4', poster: '/demo/site-3d.webp', width: 800, height: 450 },
  dub: { webm: '/demo/dub.webm', mp4: '/demo/dub.mp4', poster: '/demo/dub.webp', width: 800, height: 450 },
  godot: { webm: '/demo/godot.webm', mp4: '/demo/godot.mp4', poster: '/demo/godot.webp', width: 800, height: 450 },
  local: { webm: '/demo/local.webm', mp4: '/demo/local.mp4', poster: '/demo/local.webp', width: 800, height: 450 },
}
