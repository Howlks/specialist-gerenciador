'use client'
import { useIdioma } from '@/lib/i18n/IdiomaProvider'
import { criarTradutor } from '@/lib/i18n/traduzir'
import { useToast } from '@/components/Toast'
import s from './SeletorIdioma.module.css'

export function SeletorIdioma({ className }: { className?: string }) {
  const { T, trocar } = useIdioma()
  const avisar = useToast()
  const escolher = (l: 'pt' | 'en') => {
    if (l === T.lang) return
    trocar(l)
    avisar(criarTradutor(l).t('lang.changed'))
  }
  return (
    <div className={[s.idioma, className].filter(Boolean).join(' ')} role="group" aria-label="Idioma / Language">
      <button type="button" lang="pt-BR" aria-label="Português" aria-pressed={T.lang === 'pt'} onClick={() => escolher('pt')}>
        PT
      </button>
      <button type="button" lang="en" aria-label="English" aria-pressed={T.lang === 'en'} onClick={() => escolher('en')}>
        EN
      </button>
    </div>
  )
}
