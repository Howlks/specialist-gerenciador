'use client'
// `/skills/index.json` (site/install-with-ai.md R16): the skill `.zip` files the "Publish site" step wrote. The site
// reads it at runtime, once per page load and only for the Claude chat: the chosen AI, or a skill in "Claude in the browser" of My setup. Without it (a local build, a
// step that wrote nothing, no network) no item has a `.zip`.
import { useEffect, useState } from 'react'
import { readSkillIndex, type SkillIndex } from '@specialist-agent/core/web-install'

export const SKILL_INDEX_URL = '/skills/index.json'
const EMPTY: SkillIndex = new Map()
let asked: Promise<SkillIndex> | null = null

/** The index, read once; anything that fails or is not an index is an empty one. */
export function loadSkillIndex(f: typeof fetch = fetch): Promise<SkillIndex> {
  asked ??= Promise.resolve()
    .then(() => f(SKILL_INDEX_URL))
    .then((r) => (r.ok ? r.json() : null))
    .then(readSkillIndex, () => EMPTY)
  return asked
}

/** For the tests: forget the index read. */
export const _resetSkillIndex = () => {
  asked = null
}

/** The index, once `on`; empty until it arrives. */
export function useSkillIndex(on: boolean): SkillIndex {
  const [index, setIndex] = useState<SkillIndex>(EMPTY)
  useEffect(() => {
    if (!on) return
    let live = true
    void loadSkillIndex().then((i) => {
      if (live) setIndex(i)
    })
    return () => {
      live = false
    }
  }, [on])
  return index
}
