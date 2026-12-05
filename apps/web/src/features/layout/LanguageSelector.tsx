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
      {/* The name starts with the letters on the button, so a voice command that says them reaches it. */}
      <button type="button" lang="pt-BR" aria-pressed={T.lang === 'pt'} onClick={() => choose('pt')}>
        PT <span className="sr">(Português)</span>
      </button>
      <button type="button" lang="en" aria-pressed={T.lang === 'en'} onClick={() => choose('en')}>
        EN <span className="sr">(English)</span>
      </button>
    </div>
  )
}
