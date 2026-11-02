'use client'
// "Prefere scripts?": um .zip com instaladores para Windows e Mac que mostram cada comando antes de rodar.
// Fechado quando há o app; aberto quando os scripts são o caminho principal.
import { useRef, useState } from 'react'
import type { Item } from '@/lib/catalogo'
import { mudarEstado, useEstado } from '@/lib/estado'
import { dataCurta } from '@/lib/formato'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Rico } from '@/lib/i18n/Rico'
import { baixarArquivo, copiar, novoZip } from '@/lib/scripts-externos'
import { Botao } from '@/components/Botao'
import { Chip, Chips } from '@/components/Chip'
import { useToast } from '@/components/Toast'
import { SeletorSistema } from '../gaveta/ScriptItem'
import { nomesArquivos, preRequisitos } from '../instalador/comum'
import { genMac } from '../instalador/mac'
import { arquivosDoPacote } from '../instalador/pacote'
import { genWin } from '../instalador/windows'
import { useJanelas } from '../janelas/JanelasProvider'
import s from './Scripts.module.css'

function Passos({ os }: { os: 'win' | 'mac' }) {
  const T = useT()
  const fn = nomesArquivos(T)
  const chaves = os === 'win' ? (['steps.w1', 'steps.w2', 'steps.w3'] as const) : (['steps.m1', 'steps.m2', 'steps.m3'] as const)
  return (
    <ol className={s.passos}>
      {chaves.map((k) => (
        <li key={k}>
          <Rico texto={T.t(k)} pecas={{ f: <b>{os === 'win' ? fn.bat : fn.cmd}</b> }} />
        </li>
      ))}
    </ol>
  )
}

export function Scripts({ lista, pulados, principal }: { lista: Item[]; pulados: Item[]; principal: boolean }) {
  const T = useT()
  const avisar = useToast()
  const { abrir } = useJanelas()
  const { os: salvo, pc, termo } = useEstado()
  const [aberto, setAberto] = useState<boolean | null>(null)
  const [baixando, setBaixando] = useState(false)
  const pre = useRef<HTMLPreElement>(null)
  const os = salvo === 'mac' ? 'mac' : 'win'
  const ctx = { T, marca: pc.brand, data: dataCurta(T.lang) }
  const script = lista.length ? (os === 'win' ? genWin(lista, ctx) : genMac(lista, ctx)) : ''
  const baixar = async () => {
    if (!termo) return avisar(T.t('dl.termoFirst'))
    if (!lista.length) return avisar(T.t('app.nothingToInstall'))
    setBaixando(true)
    try {
      const fn = nomesArquivos(T)
      const zip = await novoZip()
      const pasta = zip.folder(fn.dir)
      for (const a of arquivosDoPacote(lista, pulados, ctx)) pasta.file(a.nome, a.conteudo, a.executavel ? { unixPermissions: '755' } : undefined)
      baixarArquivo(await zip.generateAsync({ type: 'blob', platform: 'UNIX' }), fn.zip)
      avisar(T.t('dl.done', { r: fn.readme }))
    } catch {
      avisar(T.t('dl.fail'))
    } finally {
      setBaixando(false)
    }
  }
  const copiarScript = async () => {
    if (!termo) return avisar(T.t('copy.termoFirst'))
    const r = await copiar(script, pre.current)
    avisar(T.t(r === 'ok' ? 'copy.ok' : r === 'selecionado' ? 'copy.sel' : 'copy.fail'))
  }
  const necessarios = preRequisitos(lista, os)
  return (
    <details className={s.caixa} open={aberto ?? principal} onToggle={(e) => setAberto(e.currentTarget.open)}>
      <summary>
        <b>{T.t(principal ? 'set.scriptsH' : 'set.scriptsQ')}</b>
        <span className="note">{T.t('set.scriptsSub')}</span>
      </summary>
      <div className={s.corpo}>
        <div>
          <span className="lbl">{T.t('set.os')}</span>
          <SeletorSistema />
        </div>
        {necessarios.length > 0 && (
          <div>
            <span className="lbl">{T.t('set.needs')}</span>
            <Chips>
              {necessarios.map((n) => <Chip key={n} title={T.preInfo(n)}>{T.preL(n)}</Chip>)}
            </Chips>
          </div>
        )}
        <label className="check">
          <input type="checkbox" checked={termo} onChange={(e) => mudarEstado((x) => ({ ...x, termo: e.target.checked }))} />
          <span>
            <Rico texto={T.t('set.termo')} pecas={{ link: <button type="button" className="link" onClick={() => abrir('termo')}>{T.t('set.termoLink')}</button> }} />
          </span>
        </label>
        {lista.length ? (
          <>
            <div className="row-btns">
              <Botao variante="pri" icone="dl" disabled={!termo || baixando} onClick={() => void baixar()}>
                {T.t('set.dl')}
              </Botao>
              <Botao icone="copy" disabled={!termo} onClick={() => void copiarScript()}>
                {T.t('set.copy')}
              </Botao>
            </div>
            <Passos os={os} />
            <details className={s.previa}>
              <summary>{T.tn('set.preview', script.split('\n').length)}</summary>
              <pre ref={pre}>{script}</pre>
            </details>
          </>
        ) : (
          <p className="note">{T.t('set.allInst')}</p>
        )}
      </div>
    </details>
  )
}
