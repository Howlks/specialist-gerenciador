'use client'
// Página do selo: o que ele é, a prévia e o trecho para colar no README, para um item ou um pack do catálogo.
import { useRef, useState } from 'react'
import { ITENS, PACKS } from '@/lib/catalogo'
import { useConfig } from '@/lib/config-contexto'
import type { Idioma } from '@/lib/i18n/detectar'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { copiar } from '@/lib/scripts-externos'
import { Botao } from '@/components/Botao'
import { Segmentado } from '@/components/Segmentado'
import { useToast } from '@/components/Toast'
import { ARQUIVO_SELO, trechosDoSelo } from './trechos'
import s from './Selo.module.css'

type Formato = 'markdown' | 'html'

function Trecho({ texto, rotulo }: { texto: string; rotulo: string }) {
  const T = useT()
  const avisar = useToast()
  const campo = useRef<HTMLPreElement>(null)
  const copiarTrecho = async () => {
    const r = await copiar(texto, campo.current)
    avisar(T.t(r === 'ok' ? 'selo.copied' : 'app.copyManual'))
  }
  return (
    <div className={s.trecho}>
      <pre ref={campo} tabIndex={0} aria-label={rotulo}>
        {texto}
      </pre>
      <Botao tamanho="sm" variante="pri" icone="copy" onClick={() => void copiarTrecho()}>
        {T.t('app.copy')}
      </Botao>
    </div>
  )
}

export function Selo() {
  const T = useT()
  const { marca } = useConfig()
  const [alvo, setAlvo] = useState('item:superpowers')
  // O idioma do selo segue o da página (que só se sabe depois de abrir) até a pessoa escolher outro.
  const [escolhido, setLang] = useState<Idioma | null>(null)
  const lang = escolhido ?? T.lang
  const [formato, setFormato] = useState<Formato>('markdown')
  const [tipo, id] = alvo.split(':') as ['item' | 'pack', string]
  const t = trechosDoSelo(marca.url, tipo === 'pack' ? { pack: id } : { item: id }, lang)
  return (
    <div className="tela">
      <div>
        <h1 className={s.titulo}>{T.t('selo.h')}</h1>
        <p className={s.lede}>{T.t('selo.lede')}</p>
      </div>
      <div className={s.exemplo}>
        <img src={ARQUIVO_SELO[lang]} alt={lang === 'en' ? 'Install with Specialist Agent' : 'Instalar com Specialist Agent'} height={22} />
      </div>
      <section className={s.caixa} aria-labelledby="selo-gerar">
        <h2 id="selo-gerar">{T.t('selo.makeH')}</h2>
        <label className={s.campo}>
          <span className="lbl">{T.t('selo.pick')}</span>
          <select value={alvo} onChange={(e) => setAlvo(e.target.value)}>
            <optgroup label={T.t('selo.items')}>
              {ITENS.map((m) => (
                <option key={m.id} value={`item:${m.id}`}>
                  {T.nome(m)}
                </option>
              ))}
            </optgroup>
            <optgroup label={T.t('selo.packs')}>
              {PACKS.map((p) => (
                <option key={p.id} value={`pack:${p.id}`}>
                  {T.tx(p, 'name')}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <div className={s.linha}>
          <Segmentado<Idioma> rotulo={T.t('selo.lang')} valor={lang} aoMudar={setLang} opcoes={[{ valor: 'pt', rotulo: 'Português' }, { valor: 'en', rotulo: 'English' }]} />
          <Segmentado<Formato> rotulo={T.t('selo.format')} valor={formato} aoMudar={setFormato} opcoes={[{ valor: 'markdown', rotulo: 'Markdown' }, { valor: 'html', rotulo: 'HTML' }]} />
        </div>
        <Trecho texto={formato === 'markdown' ? t.markdown : t.html} rotulo={T.t('selo.codeAria')} />
        <p className="note">
          {T.t('selo.goes')}{' '}
          <a className="link" href={t.link}>
            {t.link.replace(/^https?:\/\//, '')}
          </a>
        </p>
      </section>
      <section className={s.caixa} aria-labelledby="selo-regras">
        <h2 id="selo-regras">{T.t('selo.rulesH')}</h2>
        <ul className={s.regras}>
          <li>{T.t('selo.r1')}</li>
          <li>{T.t('selo.r2')}</li>
          <li>{T.t('selo.r3')}</li>
          <li>{T.t('selo.r4')}</li>
        </ul>
      </section>
    </div>
  )
}
