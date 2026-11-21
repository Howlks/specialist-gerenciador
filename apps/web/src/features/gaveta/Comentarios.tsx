'use client'
// Comentários de cada pacote com o giscus (guardados nas Discussions do GitHub). Só aparece com os quatro campos de
// comunidade.giscus preenchidos no data/config.json, e o script do giscus.app só carrega quando a pessoa clica.
// Cada pacote tem a própria conversa, pelo termo fixo "pacote:<id>": mudar o endereço da página não perde nada.
import { useEffect, useRef, useState } from 'react'
import type { Item } from '@/lib/catalogo'
import { giscusLigado } from '@/lib/config'
import { useConfig } from '@/lib/config-contexto'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import s from './GavetaItem.module.css'

export const termoGiscus = (id: string) => `pacote:${id}`

export function Comentarios({ item }: { item: Item }) {
  const T = useT()
  const config = useConfig()
  const [aberto, setAberto] = useState(false)
  const caixa = useRef<HTMLDivElement>(null)
  const g = config.comunidade.giscus
  const ligado = giscusLigado(config)
  useEffect(() => {
    const alvo = caixa.current
    if (!aberto || !ligado || !alvo) return
    const sc = document.createElement('script')
    sc.src = 'https://giscus.app/client.js'
    sc.async = true
    sc.crossOrigin = 'anonymous'
    const dados: Record<string, string> = {
      repo: g.repo,
      'repo-id': g.repoId,
      category: g.categoria,
      'category-id': g.categoriaId,
      mapping: 'specific',
      term: termoGiscus(item.id),
      strict: '1',
      'reactions-enabled': '1',
      'emit-metadata': '0',
      'input-position': 'top',
      theme: 'preferred_color_scheme',
      lang: T.en ? 'en' : 'pt',
      loading: 'lazy',
    }
    for (const [k, v] of Object.entries(dados)) sc.setAttribute(`data-${k}`, v)
    alvo.appendChild(sc)
    return () => {
      alvo.replaceChildren()
    }
  }, [aberto, ligado, g.repo, g.repoId, g.categoria, g.categoriaId, item.id, T.en])
  if (!ligado) return null
  return (
    <section className={s.secao} aria-labelledby="comentarios-h">
      <h3 id="comentarios-h" className="h4">
        {T.t('coment.h')}
      </h3>
      <p className="note">{T.t('coment.nota')}</p>
      {aberto ? (
        <div ref={caixa} className="giscus" />
      ) : (
        <div className="row-btns">
          <Botao tamanho="sm" icone="people" onClick={() => setAberto(true)}>
            {T.t('coment.btn')}
          </Botao>
          <Botao tamanho="sm" icone="github" href={`https://github.com/${g.repo}/discussions`} externo>
            {T.t('coment.github')}
          </Botao>
        </div>
      )}
    </section>
  )
}
