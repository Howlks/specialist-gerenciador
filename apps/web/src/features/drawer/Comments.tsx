'use client'
// Comments for each package with giscus (stored in GitHub Discussions). Only shows with the four
// comunidade.giscus fields filled in data/config.json, and the giscus.app script only loads when the user clicks.
// Each package has its own thread, through the fixed term "pacote:<id>": changing the page address loses nothing.
import { useEffect, useRef, useState } from 'react'
import type { Item } from '@/lib/catalog'
import { giscusOn } from '@/lib/config'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import s from './ItemDrawer.module.css'

const giscusTerms = (id: string) => `pacote:${id}`

export function Comments({ item }: { item: Item }) {
  const T = useT()
  const config = useConfig()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const g = config.comunidade.giscus
  const on = giscusOn(config)
  useEffect(() => {
    const target = box.current
    if (!open || !on || !target) return
    const sc = document.createElement('script')
    sc.src = 'https://giscus.app/client.js'
    sc.async = true
    sc.crossOrigin = 'anonymous'
    const data: Record<string, string> = {
      repo: g.repo,
      'repo-id': g.repoId,
      category: g.categoria,
      'category-id': g.categoriaId,
      mapping: 'specific',
      term: giscusTerms(item.id),
      strict: '1',
      'reactions-enabled': '1',
      'emit-metadata': '0',
      'input-position': 'top',
      theme: 'preferred_color_scheme',
      lang: T.en ? 'en' : 'pt',
      loading: 'lazy',
    }
    for (const [k, v] of Object.entries(data)) sc.setAttribute(`data-${k}`, v)
    target.appendChild(sc)
    return () => {
      target.replaceChildren()
    }
  }, [open, on, g.repo, g.repoId, g.categoria, g.categoriaId, item.id, T.en])
  if (!on) return null
  return (
    <section className={s.secao} aria-labelledby="comentarios-h">
      <h3 id="comentarios-h" className="h4">
        {T.t('coment.h')}
      </h3>
      <p className="note">{T.t('coment.nota')}</p>
      {open ? (
        <div ref={box} className="giscus" />
      ) : (
        <div className="row-btns">
          <Button tamanho="sm" icone="people" onClick={() => setOpen(true)}>
            {T.t('coment.btn')}
          </Button>
          <Button tamanho="sm" icone="github" href={`https://github.com/${g.repo}/discussions`} externo>
            {T.t('coment.github')}
          </Button>
        </div>
      )}
    </section>
  )
}
