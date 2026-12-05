import { useLayoutEffect, useRef } from 'react'
import { useUi } from '../../state/context'
import { ClaudeCodeBanner } from '../claude/ClaudeCodeBanner'
import { UpdateBanner } from '../updates/UpdateBanner'
import { AgentConnection } from './AgentConnection'
import { Sidebar } from './Sidebar'
import { VIEWS } from './views'
import s from './Layout.module.css'

/** Window frame: sidebar, top of the screen and the content. */
export function Layout() {
  const view = useUi((st) => st.view)
  const ref = useRef<HTMLDivElement>(null)
  const { Top, Body } = VIEWS[view]
  // Switching screens goes back to the top; redrawing the same screen keeps the scroll.
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = 0
  }, [view])
  return (
    <>
      <AgentConnection />
      <div className={s.shell}>
        <Sidebar />
        <main className={s.main}>
          <header className={s.top}>
            <Top />
          </header>
          <div className={s.view} ref={ref}>
            <UpdateBanner />
            <ClaudeCodeBanner />
            <Body />
          </div>
        </main>
      </div>
    </>
  )
}
