'use client'
import { useLanguage } from '@/lib/i18n/LanguageProvider'
import { createTranslator } from '@/lib/i18n/translate'
import { useToast } from '@/components/Toast'
import s from './LanguageSelector.module.css'

export function LanguageSelector({ className }: { className?: string }) {
  const { T, setLanguage } = useLanguage()
  const notify = useToast()
  const choose = (l: 'pt' | 'en') => {
    if (l === T.lang) return
    setLanguage(l)
    notify(createTranslator(l).t('lang.changed'))
  }
  return (
    <div className={[s.language, className].filter(Boolean).join(' ')} role="group" aria-label="Idioma / Language">
      <button type="button" lang="pt-BR" aria-label="Português" aria-pressed={T.lang === 'pt'} onClick={() => choose('pt')}>
        PT
      </button>
      <button type="button" lang="en" aria-label="English" aria-pressed={T.lang === 'en'} onClick={() => choose('en')}>
        EN
      </button>
    </div>
  )
}
