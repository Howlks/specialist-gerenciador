// Which tools of a connector the profile keeps (manager/profiles-screen.md R13): a list to mark, with what each one weighs
// by the measurement of this computer. Every tool marked is the same as no choice: the connector stays whole.
import type { ContextItemView } from '../../../../shared/types'
import { ActionsRow } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { useI18n } from '../../state/context'
import s from './Profiles.module.css'

export function ToolChoice({ item, chosen, onChange }: { item: ContextItemView & { tools: NonNullable<ContextItemView['tools']> }; chosen: string[] | null; onChange: (tools: string[] | null) => void }) {
  const { t, fmtNum } = useI18n()
  const { tools } = item
  // A name the measurement does not have (another version of the connector) stays in the list as it was written.
  const others = (chosen ?? []).filter((x) => !tools.some((y) => y.name === x))
  const kept = tools.filter((x) => !chosen || chosen.includes(x.name))
  const sum = (list: typeof tools) => list.reduce((n, x) => n + x.tokens, 0)
  const keep = (names: string[]) => onChange(names.length === tools.length ? null : [...names, ...others])
  const toggle = (name: string) => keep(tools.map((x) => x.name).filter((x) => (x === name) !== kept.some((y) => y.name === x)))
  return (
    <details className={s.tools}>
      <summary>
        {t('pf.ed.tools', item.name)}: <b>{t('pf.ed.toolsKept', kept.length, tools.length, fmtNum(sum(kept)), fmtNum(sum(tools)))}</b>
      </summary>
      {item.namesOnly && <p>{t('pf.ed.toolsNames')}</p>}
      <ActionsRow>
        <Button small disabled={kept.length === tools.length} onClick={() => keep(tools.map((x) => x.name))}>
          {t('pf.ed.toolsAll')}
        </Button>
        <Button small disabled={!kept.length} onClick={() => keep([])}>
          {t('pf.ed.toolsClear')}
        </Button>
      </ActionsRow>
      <ul aria-label={t('pf.ed.tools', item.name)}>
        {tools.map((x) => (
          <li key={x.name}>
            <label>
              <input type="checkbox" checked={kept.includes(x)} onChange={() => toggle(x.name)} />
              <code>{x.name}</code>
              <small>
                ~{fmtNum(x.tokens)}
                {!x.on && ` · ${t('pf.ed.toolOff')}`}
              </small>
            </label>
          </li>
        ))}
      </ul>
    </details>
  )
}
