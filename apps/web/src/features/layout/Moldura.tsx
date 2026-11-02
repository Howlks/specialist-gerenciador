'use client'
// Tudo o que envolve as páginas do site: estados compartilhados, topo, rodapé, régua, gaveta e janelas.
import type { ReactNode } from 'react'
import type { ConfigPublica } from '@/lib/config'
import { ConfigProvider } from '@/lib/config-contexto'
import { IdiomaProvider } from '@/lib/i18n/IdiomaProvider'
import { ToastProvider } from '@/components/Toast'
import { DialogoApp } from '../app-ponte/DialogoApp'
import { PonteProvider } from '../app-ponte/PonteProvider'
import { DialogoApoio } from '../apoio/DialogoApoio'
import { ContaProvider } from '../conta/ContaProvider'
import { GavetaItem } from '../gaveta/GavetaItem'
import { GavetaProvider } from '../gaveta/GavetaProvider'
import { JanelasProvider } from '../janelas/JanelasProvider'
import { DialogoPC } from '../meu-pc/DialogoPC'
import { DialogoTermo } from '../termo/Termo'
import { AvisoTopo } from './AvisoTopo'
import { Cabecalho } from './Cabecalho'
import { EfeitosDeUrl } from './EfeitosDeUrl'
import { Regua } from './Regua'
import { Rodape } from './Rodape'

interface Props {
  config: ConfigPublica
  agoraInicial: number
  children: ReactNode
}

export function Moldura({ config, agoraInicial, children }: Props) {
  return (
    <ConfigProvider config={config}>
      <IdiomaProvider agoraInicial={agoraInicial}>
        <ToastProvider>
          <JanelasProvider>
            <PonteProvider>
              <ContaProvider>
                <GavetaProvider>
                  <EfeitosDeUrl />
                  <AvisoTopo />
                  <Cabecalho />
                  <main className="gutter principal">
                    <div className="wrap">{children}</div>
                  </main>
                  <Rodape />
                  <Regua />
                  <GavetaItem />
                  <DialogoPC />
                  <DialogoApoio />
                  <DialogoTermo />
                  <DialogoApp />
                </GavetaProvider>
              </ContaProvider>
            </PonteProvider>
          </JanelasProvider>
        </ToastProvider>
      </IdiomaProvider>
    </ConfigProvider>
  )
}
