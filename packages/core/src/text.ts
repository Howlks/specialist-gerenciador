// Text helpers used in the search: without accents, lowercase and normal spaces.

export const noAccents = (s: unknown): string => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '')

export const norm = (s: unknown): string => noAccents(s).toLowerCase().replace(/\s+/g, ' ').trim()
