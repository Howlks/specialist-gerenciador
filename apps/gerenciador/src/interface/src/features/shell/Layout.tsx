import { useLayoutEffect, useRef } from 'react'
import { useUi } from '../../state/context'
import { UpdateBanner } from '../updates/UpdateBanner'
import { ConexaoAgente } from './ConexaoAgente'
import { Sidebar } from './Sidebar'
import { VIEWS } from './views'
import s from './Layout.module.css'

/** Moldura da janela: barra lateral, topo da tela e o conteúdo. */
export function Layout() {
  const view = useUi((st) => st.view)
  const ref = useRef<HTMLDivElement>(null)
  const { Top, Body } = VIEWS[view]
  // Trocar de tela volta para o começo; redesenhar a mesma tela mantém a rolagem.
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = 0
  }, [view])
  return (
    <>
      <ConexaoAgente />
      <div className={s.shell}>
        <Sidebar />
        <main className={s.main}>
          <header className={s.top}>
            <Top />
          </header>
          <div className={s.view} ref={ref}>
            <UpdateBanner />
            <Body />
          </div>
        </main>
      </div>
    </>
  )
}
