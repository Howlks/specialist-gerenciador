'use client'
// Faixa de patrocínio: separada da vitrine, sempre com o selo "Patrocinado", e só com contrato em dia.
import { patrociniosAtivos } from '@/lib/config'
import { useConfig } from '@/lib/config-contexto'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Secao } from '@/components/Secao'
import s from './Patrocinios.module.css'

export function Patrocinios() {
  const T = useT()
  const { patrocinios } = useConfig()
  const ativos = patrociniosAtivos(patrocinios, new Date(T.agora).toISOString().slice(0, 10))
  if (!ativos.length) return null
  return (
    <Secao id="patrocinio" titulo={T.t('home.sponH')} sub={T.t('home.sponSub')}>
      <div className={s.grade}>
        {ativos.map((p) => {
          const texto = (T.en && p.textoEn) || p.texto
          return (
            <a key={p.url} className={s.cartao} href={p.url} target="_blank" rel="sponsored noopener">
              <small>{T.t('spon.tag')}</small>
              <b>{p.nome}</b>
              {texto && <span className="note">{texto}</span>}
            </a>
          )
        })}
      </div>
    </Secao>
  )
}
