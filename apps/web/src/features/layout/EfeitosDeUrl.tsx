'use client'
// Ao abrir qualquer página: detecta o PC na primeira visita, leva os links antigos (/#explorar) para as
// páginas novas e carrega o setup de um link compartilhado (?setup=SA-...).
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { idsDoCodigo } from '@/lib/codigos'
import { lerEstado } from '@/lib/estado'
import { detectLang, pistasDoNavegador } from '@/lib/i18n/detectar'
import { criarTradutor } from '@/lib/i18n/traduzir'
import { detectarNaPrimeiraVisita } from '../meu-pc/usePC'
import { useAcoesSetup } from '../setup/useSetup'

const ROTAS_ANTIGAS: Record<string, string> = {
  inicio: '/',
  explorar: '/explorar',
  pacotes: '/packs',
  packs: '/packs',
  setup: '/setup',
  'como-funciona': '/como-funciona',
  cursos: '/',
}

/** "#explorar" → "/explorar"; hash que não é de uma tela antiga devolve "". */
export function rotaDoHash(hash: string): string {
  const base = hash.replace(/^#/, '').split(/[#/]/)[0]
  return ROTAS_ANTIGAS[base] ?? ''
}

export function EfeitosDeUrl() {
  const router = useRouter()
  const { adicionar } = useAcoesSetup()
  useEffect(() => {
    detectarNaPrimeiraVisita()
    const u = new URL(location.href)
    const codigo = u.searchParams.get('setup')
    if (codigo) {
      const ids = idsDoCodigo(codigo)
      if (ids.length) {
        const T = criarTradutor(detectLang({ ...pistasDoNavegador(), saved: lerEstado().lang }))
        adicionar(ids, T.t('toast.setupLink'))
      }
      u.searchParams.delete('setup')
      history.replaceState(history.state, '', u.pathname + u.search + u.hash)
    }
    const destino = rotaDoHash(u.hash)
    if (destino) router.replace(destino + u.search)
    // só na primeira abertura da página
  }, [])
  return null
}
