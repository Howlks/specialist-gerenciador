// Peças comuns dos testes: tradutor, PC de exemplo e as telas com todos os estados do site.
import { createElement, type ReactNode } from 'react'
import { montarConfigPublica, type ConfigPublica } from '@/lib/config'
import { ConfigProvider } from '@/lib/config-contexto'
import type { PC } from '@/lib/estado'
import { IdiomaProvider } from '@/lib/i18n/IdiomaProvider'
import { criarTradutor } from '@/lib/i18n/traduzir'
import { ToastProvider } from '@/components/Toast'
import { PonteProvider } from '@/features/app-ponte/PonteProvider'
import { ContaProvider } from '@/features/conta/ContaProvider'
import { GavetaProvider } from '@/features/gaveta/GavetaProvider'
import { JanelasProvider } from '@/features/janelas/JanelasProvider'

export const PT = criarTradutor('pt', Date.parse('2026-11-02T12:00:00Z'))
export const EN = criarTradutor('en', Date.parse('2026-11-02T12:00:00Z'))
export const pc = (p: Partial<PC>): PC => ({ os: '', brand: '', vram: '', ram: '', gpu: '', lap: 0, note: '', src: 'manual', ...p })

export function Provedores({ children, config = montarConfigPublica({}) }: { children: ReactNode; config?: ConfigPublica }) {
  const camadas = [GavetaProvider, ContaProvider, PonteProvider, JanelasProvider, ToastProvider]
  const dentro = camadas.reduce<ReactNode>((filho, Camada) => createElement(Camada, null, filho), children)
  return createElement(ConfigProvider, { config }, createElement(IdiomaProvider, { agoraInicial: Date.now() }, dentro))
}
