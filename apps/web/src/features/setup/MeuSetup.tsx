'use client'
// My setup: what the user plugged in, with the dependencies, and the panel to install.
import { useState } from 'react'
import { codigoDoSetup } from '@/lib/codigos'
import { useConfig } from '@/lib/config-contexto'
import { useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { useToast } from '@/components/Toast'
import { Vazio } from '@/components/Vazio'
import { useInstalados } from '../instalados/useInstalados'
import { Compartilhar } from './Compartilhar'
import { GruposSetup } from './GruposSetup'
import { PainelInstalar, PainelVazio } from './PainelInstalar'
import { itensDoSetup, paraInstalar, resolver } from './resolver'
import { useAcoesSetup } from './useSetup'
import s from './MeuSetup.module.css'

function SetupVazio({ desfazer }: { desfazer: (() => void) | null }) {
  const T = useT()
  return (
    <div className={s.setup}>
      <div className={s.principal}>
        <Vazio titulo={T.t('set.emptyH')} principal>
          <p>{T.t('set.emptySub')}</p>
          <div className="row-btns">
            <Botao variante="pri" href="/explorar">{T.t('set.emptyExplore')}</Botao>
            <Botao href="/packs">{T.t('set.emptyPacks')}</Botao>
          </div>
          {desfazer && (
            <p className="note">
              {T.t('set.clearedUndo')}{' '}
              <button type="button" className="link" onClick={desfazer} autoFocus>
                {T.t('set.undo')}
              </button>
            </p>
          )}
        </Vazio>
      </div>
      <PainelVazio />
    </div>
  )
}

export function MeuSetup() {
  const T = useT()
  const avisar = useToast()
  const { setup, incl } = useEstado()
  const { marca } = useConfig()
  const instalado = useInstalados()
  const { trocarTudo } = useAcoesSetup()
  const [antes, setAntes] = useState<string[] | null>(null)
  const [compartilhando, setCompartilhando] = useState(false)
  if (!setup.length) {
    const desfazer = antes?.length ? () => (trocarTudo(antes), setAntes(null), avisar(T.t('set.restored'))) : null
    return <SetupVazio desfazer={desfazer} />
  }
  const { porque } = resolver(setup)
  const todos = itensDoSetup(setup)
  const instalados = todos.filter((m) => instalado(m.id))
  const aInstalar = paraInstalar(todos, (id) => !!instalado(id), incl)
  const limpar = () => {
    setAntes(setup)
    setCompartilhando(false)
    trocarTudo([])
    avisar(T.t('set.cleared'))
  }
  return (
    <div className={s.setup}>
      <div className={s.principal}>
        <div className={s.cab}>
          <div>
            <h1>{T.t('set.h')}</h1>
            <p className="note">
              {T.tn('set.count', todos.length)} {T.t('set.depsNote')}
              {instalados.length > 0 && ' ' + T.tn('set.instCount', instalados.length)}
            </p>
          </div>
          <div className="row-btns">
            <Botao tamanho="sm" icone="share" onClick={() => setCompartilhando(true)}>
              {T.t('set.share')}
            </Botao>
            <Botao tamanho="sm" onClick={limpar}>
              {T.t('set.clear')}
            </Botao>
          </div>
        </div>
        {compartilhando && <Compartilhar codigo={codigoDoSetup(setup, marca.prefixoCodigo)} />}
        <GruposSetup lista={todos} porque={porque} />
      </div>
      <PainelInstalar todos={todos} aInstalar={aInstalar} instalados={instalados} />
    </div>
  )
}
