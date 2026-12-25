// The confirmations of "Perfis" (manager/profiles-screen.md R11, R15, R17): what applying a profile, or going back, turns
// on and stashes, the files it touches, the seals of what turns on and the savings, before anything changes.
import type { ChangeItem, ProfileChange } from '../../../../shared/types'
import { Banner, PathText } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../../components/Modal'
import { AI_LABEL } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import type { ProfileRequest } from '../../state/store'
import { Reasons } from '../team/Policy'
import { CacheWarning } from './CacheWarning'
import { Loading, WholeNotes } from './parts'
import s from './Profiles.module.css'

function ItemList({ title, items, empty }: { title: string; items: ChangeItem[]; empty: string }) {
  const { fmtNum } = useI18n()
  return (
    <section>
      <h3>{title}</h3>
      {items.length ? (
        <ul>
          {items.map((i) => (
            <li key={i.id}>
              {i.name} {i.tokens > 0 && <small>~{fmtNum(i.tokens)}</small>}
            </li>
          ))}
        </ul>
      ) : (
        <p>{empty}</p>
      )}
    </section>
  )
}

function Parts({ change, ai, mode }: { change: ProfileChange; ai: ProfileRequest['ai']; mode: ProfileRequest['mode'] }) {
  const { t, fmtNum } = useI18n()
  const flagged = change.security?.flagged ?? []
  const unread = change.security?.counts.none ?? 0
  const tools = change.tools ?? []
  const nothing = !change.enable.length && !change.store.length && !tools.length
  const one = mode === 'store' || mode === 'return'
  return (
    <div className={s.parts}>
      {!!change.stops?.length && (
        <Banner icon="alert" tone="bad" alert>
          {t('pol.stops')}
          <Reasons list={change.stops} />
          {mode === 'apply' && t('pol.pinHint')}
        </Banner>
      )}
      <p className={s.sum}>
        {nothing ? t('pf.m.nothing') : change.savings > 0 ? t('pf.m.saves', fmtNum(change.savings), fmtNum(change.total)) : change.savings < 0 ? t('pf.m.adds', fmtNum(-change.savings), fmtNum(change.total)) : t('pf.m.same', fmtNum(change.total))}
      </p>
      {change.budget !== null && change.total > change.budget && <p className={s.over}>{t('pf.over', fmtNum(change.total - change.budget))}</p>}
      <CacheWarning ai={ai} kinds={[...change.enable, ...change.store].map((i) => i.kind)} savings={change.savings} />
      {/* One item: the title already says which, and whether it goes or comes back. */}
      {!one && (
        <>
          <ItemList title={t('pf.m.enable', change.enable.length)} items={change.enable} empty={t('pf.m.enableNone')} />
          <ItemList title={t('pf.m.store', change.store.length)} items={change.store} empty={t('pf.m.storeNone')} />
        </>
      )}
      {(tools.length > 0 || !!change.whole?.length || !!change.unknown?.length) && (
        <section>
          <h3>{t('pf.m.tools')}</h3>
          {tools.map((x) => (
            <p key={x.connector}>{x.total ? t('pf.m.toolsKept', x.connector, x.on, x.total, x.off.join(', ')) : t('pf.m.toolsBack', x.connector)}</p>
          ))}
          <WholeNotes change={change} />
        </section>
      )}
      {change.pinned.length > 0 && <ItemList title={t('pf.m.pinned', change.pinned.length)} items={change.pinned} empty="" />}
      {change.enable.length > 0 && change.security && (
        <section>
          <h3>{t('pf.m.security')}</h3>
          <p>{flagged.length ? t('pf.m.flagged', flagged.map((f) => f.name).join(', ')) : t('pf.m.noFlag')}</p>
          {unread > 0 && <p>{t('pf.m.unread', unread)}</p>}
        </section>
      )}
      {!nothing && (
        <section>
          <h3>{t('pf.m.files')}</h3>
          <div className={s.files} tabIndex={0} role="region" aria-label={t('pf.m.files')}>
            {change.files.map((f) => (
              <PathText key={f}>{f}</PathText>
            ))}
          </div>
        </section>
      )}
      {change.restart && (
        <Banner icon="info" tone="info">
          {t('pf.m.restart', AI_LABEL[ai])}
        </Banner>
      )}
    </div>
  )
}

/** Applying a profile (R15) or going back to the state before the profiles (R17). */
export function ProfileModal({ request, change, failed, busy }: { request: ProfileRequest; change: ProfileChange | null; failed?: boolean; busy?: boolean }) {
  const { t } = useI18n()
  const a = useActions()
  const profile = useUi((st) => st.profiles?.profiles.find((p) => p.id === request.id))
  const name = 'name' in request ? request.name : ''
  const ai = AI_LABEL[request.ai]
  const text = {
    apply: () => ({ title: t('pf.m.title', profile?.name ?? request.id ?? '', ai), sub: profile?.description, note: t('pf.m.canGoBack'), go: t('pf.m.apply'), failed: t('pf.m.failed') }),
    restore: () => ({ title: t('pf.m.backTitle', ai), sub: t('pf.m.backSub'), note: t('pf.m.backNote'), go: t('pf.m.back'), failed: t('pf.m.failed') }),
    store: () => ({ title: t('lm.storeTitle', name, ai), sub: t('lm.storeSub'), note: t('lm.storeNote'), go: t('rl.store'), failed: t('lm.gone') }),
    return: () => ({ title: t('lm.returnTitle', name, ai), sub: t('lm.returnSub'), note: t('lm.returnNote'), go: t('rl.return'), failed: t('lm.gone') }),
  }[request.mode]()
  return (
    <Modal labelledBy="pf-m-h" width={600} onClose={a.closeModal}>
      <ModalHeader id="pf-m-h" title={text.title} sub={text.sub} />
      <ModalBody>
        {failed ? (
          <Banner icon="alert" tone="bad" alert>
            {text.failed}
          </Banner>
        ) : change ? (
          <Parts change={change} ai={request.ai} mode={request.mode} />
        ) : (
          <Loading>{t('pf.m.loading')}</Loading>
        )}
      </ModalBody>
      <ModalFooter legal={change && !failed ? text.note : undefined}>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        <Button variant="pri" disabled={!change || !!change.stops?.length || failed || busy} aria-busy={busy || undefined} onClick={() => void a.confirmProfile()}>
          {text.go}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

/** Deleting the user's own profile, or taking a changed default back to the default (R11). */
export function ProfileDeleteModal({ id, error }: { id: string; error?: string }) {
  const { t } = useI18n()
  const a = useActions()
  const p = useUi((st) => st.profiles?.profiles.find((x) => x.id === id))
  if (!p) return null
  const own = p.origin === 'yours'
  return (
    <Modal labelledBy="pf-del-h" width={480} onClose={a.closeModal}>
      <ModalHeader id="pf-del-h" title={t(own ? 'pf.del.title' : 'pf.del.resetTitle', p.name)} sub={t(own ? 'pf.del.sub' : 'pf.del.resetSub')} />
      {error && (
        <ModalBody>
          <Banner icon="alert" tone="bad" alert>
            {error}
          </Banner>
        </ModalBody>
      )}
      <ModalFooter>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        <Button variant={own ? 'solidDanger' : 'pri'} onClick={() => void a.deleteProfile(id)}>
          {t(own ? 'pf.delete' : 'pf.reset')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
