'use client'
// Security section of the drawer: the seal, the curation note, the warnings and the 8 checks.
import type { CSSProperties } from 'react'
import type { AchadoSeg, Item } from '@/lib/catalogo'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { linkLegal } from '@/lib/paginas'
import { Aviso } from '@/components/Aviso'
import { Icone } from '@/components/Icone'
import { COR_SEG, achados, checksEmOrdem, commitCurto, dataSeg, estadoCheck, nivelAchado, nivelSeg, notaRevisao, textoAchado } from './seguranca'
import s from './SecaoSeguranca.module.css'

function ListaAchados({ lista }: { lista: AchadoSeg[] }) {
  const T = useT()
  return (
    <ul className={s.achados}>
      {lista.map((a, i) => {
        const nv = nivelAchado(a)
        const arquivo = typeof a.arquivo === 'string' ? a.arquivo.trim() : ''
        return (
          <li key={`${a.id}-${i}`} className={[s.ach, nv !== 'atencao' && s[nv]].filter(Boolean).join(' ')}>
            <span>
              <span className="sr">{T.t(`seg.nv.${nv}`)}: </span>
              {textoAchado(a, T)}
            </span>
            {arquivo && <code>{arquivo}</code>}
          </li>
        )
      })}
    </ul>
  )
}

export function SecaoSeguranca({ item }: { item: Item }) {
  const T = useT()
  const k = nivelSeg(item)
  if (!k) return null
  const d = dataSeg(item, T)
  const v = commitCurto(item)
  const nota = notaRevisao(item, T)
  const { fortes, info } = achados(item)
  const checks = checksEmOrdem(item)
  return (
    <div className={s.secao}>
      <h3 className="h4">{T.t('seg.h')}</h3>
      <div className={s.caixa} style={{ '--vc': COR_SEG[k] } as CSSProperties}>
        <b>{T.t(`seg.sum.${k}`)}</b>
        {d && <span>{v ? T.t('seg.whenV', { d, v }) : T.t('seg.when', { d })}</span>}
      </div>
      {nota && (
        <Aviso tipo="casa">
          <b>{T.t('seg.revH')}.</b> {nota}
        </Aviso>
      )}
      {fortes.length > 0 && (
        <div>
          <span className="lbl">{T.t('seg.achadosH')}</span>
          <ListaAchados lista={fortes} />
        </div>
      )}
      {info.length > 0 && (
        <div>
          <span className="lbl">{T.t('seg.infoH')}</span>
          <ListaAchados lista={info} />
        </div>
      )}
      {checks.length > 0 && (
        <div>
          <span className="lbl" id="sgChecks">{T.t('seg.checksH')}</span>
          <ul className={s.checks} aria-labelledby="sgChecks">
            {checks.map((c) => {
              const st = estadoCheck(c)
              return (
                <li key={c.id} className={[s.ck, st !== 'ok' && s[st]].filter(Boolean).join(' ')} title={T.t(`seg.cd.${c.id}` as 'seg.cd.origem')}>
                  <i aria-hidden="true">
                    <Icone nome={st === 'ok' ? 'check' : st === 'no' ? 'x' : 'dash'} />
                  </i>
                  <span>
                    {T.t(`seg.c.${c.id}` as 'seg.c.origem')}
                    <span className="sr"> ({T.t(`seg.st.${st}`)})</span>
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <a className={`link ${s.link}`} href={linkLegal('seguranca', T.lang)}>
        {T.t('seg.link')}
      </a>
    </div>
  )
}
