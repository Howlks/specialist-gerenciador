'use client'
// "Back to top" in the page language, on the site's own pages; the legal pages use TopButton with their text.
import { useT } from '@/lib/i18n/LanguageProvider'
import { TopButton } from './TopButton'

export const BackToTop = () => <TopButton label={useT().t('ui.backToTop')} />
