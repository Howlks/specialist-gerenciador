// A connector's tools in "Visão geral" (connector-tools.md R6, R7): the author's list from the catalog, with when it was
// checked and the token estimate, and, once the person measured the installed connector (`context --measure`), the
// measured cost in place of the estimate and the measured list when its tools are not the listed ones.
import { toolDesc, toolNamesDiffer, type ConnectorTool, type MeasuredConnector } from '@specialist-agent/core/connector-tools'
import type { CatalogItem } from '../../../../shared/catalog'
import { useI18n } from '../../state/context'
import s from './Details.module.css'

function ToolList({ tools, label }: { tools: readonly { name: string; text: string }[]; label: string }) {
  return (
    <ul className={s.tools} aria-label={label}>
      {tools.map((x) => (
        <li key={x.name}>
          <code>{x.name}</code>
          {x.text && <span>{x.text}</span>}
        </li>
      ))}
    </ul>
  )
}

/** Nothing without a listed or a measured tool (R26). */
export function ConnectorTools({ item, measured }: { item: CatalogItem | null; measured?: MeasuredConnector | null }) {
  const { t, en, fmtNum, fmtDay } = useI18n()
  const listed: ConnectorTool[] = Array.isArray(item?.tools) ? item.tools : []
  const showMeasured = !!measured && measured.tools.length > 0 && toolNamesDiffer(listed, measured.tools)
  if (!listed.length && !showMeasured) return null
  const cost = measured ? t('ct.measuredCost', fmtNum(measured.tokens), fmtDay(measured.at)) : typeof item?.toolsTok === 'number' ? t('ct.estimate', fmtNum(item.toolsTok)) : ''
  return (
    <div>
      <h3>{t('ct.h')}</h3>
      {listed.length > 0 && (
        <>
          <p className={s.small}>{t('ct.author', listed.length, fmtDay(item?.toolsCheckedAt))}</p>
          <ToolList label={t('ct.authorList')} tools={listed.map((x) => ({ name: x.name, text: toolDesc(x, en) }))} />
        </>
      )}
      {cost && <p className={s.small}>{cost}</p>}
      {showMeasured && measured && (
        <>
          <h4 className={s.toolsH}>{t('ct.measured', measured.tools.length, fmtDay(measured.at))}</h4>
          {listed.length > 0 && <p className={s.small}>{t('ct.differs')}</p>}
          <ToolList label={t('ct.measuredList')} tools={measured.tools.map((x) => ({ name: x.name, text: x.description }))} />
        </>
      )}
    </div>
  )
}
