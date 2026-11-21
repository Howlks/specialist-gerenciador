// Voltar versão, ignorar uma versão e as novidades de uma atualização (na gaveta e na Fila).
import { useState } from 'react'
import type { Changelog } from '../../../../shared/types'
import { Spinner } from '../../components/Badges'
import { ActionsRow, Note } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { ExternalLink } from '../../components/ExternalLink'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../../components/Modal'
import { nameOf } from '../../state/derived'
import { useActions, useApi, useI18n, useUi } from '../../state/context'
import s from './Versoes.module.css'

/** Novidades da versão: carregam só quando a pessoa abre (notas da Release ou o link de comparação). */
export function Novidades({ entryKey, name }: { entryKey: string; name?: string }) {
  const { t } = useI18n()
  const api = useApi()
  const [estado, setEstado] = useState<'fechado' | 'carregando' | 'pronto'>('fechado')
  const [log, setLog] = useState<Changelog | null>(null)
  const abrir = (aberto: boolean) => {
    if (!aberto || estado !== 'fechado') return
    setEstado('carregando')
    api.changelog(entryKey).then(
      (c) => (setLog(c), setEstado('pronto')),
      () => setEstado('pronto'),
    )
  }
  return (
    <details className={s.novidades} onToggle={(ev) => abrir((ev.currentTarget as HTMLDetailsElement).open)}>
      <summary>
        {t('cl.h')}
        {name ? `: ${name}` : ''}
      </summary>
      {estado === 'carregando' && (
        <p className={s.nota}>
          <Spinner /> {t('cl.loading')}
        </p>
      )}
      {estado === 'pronto' && (
        <div className={s.corpo}>
          {log?.title && <b>{log.title}</b>}
          {log?.notes ? <pre className={s.notas}>{log.notes}</pre> : <p className={s.nota}>{t('cl.none')}</p>}
          <ActionsRow>
            {log?.compare && <ExternalLink href={log.compare}>{t('cl.compare')}</ExternalLink>}
            {log?.url && <ExternalLink href={log.url}>{t('cl.release')}</ExternalLink>}
          </ActionsRow>
        </div>
      )}
    </details>
  )
}

/** Na gaveta: voltar versão e ignorar a versão nova (ou voltar a avisar). */
export function AcoesDeVersao({ entryKey }: { entryKey: string }) {
  const { t } = useI18n()
  const a = useActions()
  const prev = useUi((st) => st.scan.previous?.[entryKey])
  const info = useUi((st) => st.scan.statuses[entryKey])
  const novaVersao = info?.status === 'atualizar' ? info.latest : undefined
  if (!prev && !novaVersao && !info?.ignored) return null
  return (
    <div className={s.acoes}>
      {info?.ignored && <Note icon="info">{t('ig.badge', info.ignored)}</Note>}
      <ActionsRow>
        {prev && (
          <Button icon="refresh" onClick={() => a.askRollback(entryKey)}>
            {t('rb.action')}
          </Button>
        )}
        {novaVersao && (
          <Button variant="ghost" onClick={() => void a.ignoreVersion(entryKey, novaVersao, t('ig.ignored', novaVersao))}>
            {t('ig.action', novaVersao)}
          </Button>
        )}
        {info?.ignored && (
          <Button variant="ghost" onClick={() => void a.ignoreVersion(entryKey, null, '')}>
            {t('ig.undo')}
          </Button>
        )}
      </ActionsRow>
      {novaVersao && <Novidades entryKey={entryKey} />}
    </div>
  )
}

/** Confirmar antes de voltar: diz para qual versão, de quando, o código do plano e se é passo manual. */
export function RollbackModal({ entryKey }: { entryKey: string }) {
  const i18n = useI18n()
  const { t, rel } = i18n
  const a = useActions()
  const entries = useUi((st) => st.scan.entries)
  const byId = useUi((st) => st.byId)
  const prev = useUi((st) => st.scan.previous?.[entryKey])
  const e = entries.find((x) => x.key === entryKey)
  if (!e || !prev) return null
  const alvo = prev.version || prev.commit?.slice(0, 7) || ''
  return (
    <Modal labelledBy="rb-h" width={480} onClose={a.closeModal}>
      <ModalHeader id="rb-h" title={t('rb.title', nameOf(e, entries, byId, i18n))} sub={t('rb.sub', alvo, rel(prev.at))} />
      <ModalBody>
        {prev.how === 'pagina' && <Note icon="hand">{t('rb.manual')}</Note>}
        {prev.code && <p className={s.codigo}>{t('rb.code', prev.code)}</p>}
      </ModalBody>
      <ModalFooter>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        <Button variant="pri" icon="refresh" onClick={() => void a.confirmRollback(t('toast.queued'))}>
          {t('rb.action')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
