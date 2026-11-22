# Janela de app, PWA e tela sem agente

> Estado: pronto · Área: gerenciador

## O que faz

A janela é uma página do navegador que o agente serve. Ela abre em modo "app" (sem barra de endereço), pode ser instalada como PWA e continua abrindo com o agente desligado, quando mostra como ligar de novo.

## Regras

R1. Abrir a janela: `--app=<url> --window-size=1280,840` no Chrome, Edge ou Brave (e Chromium no Mac e no Linux).
R2. No Windows, usa o navegador padrão se for Chrome, Edge ou Brave; senão, o Edge. No Mac e no Linux, o primeiro da lista que existir.
R3. Sem nenhum desses navegadores, abre a URL no navegador padrão.
R4. Só abre URL `http:` ou `https:`. A única exceção é `ms-settings:appsfeatures`, no Windows.
R5. Links para fora (`ExternalLink`), no app: o clique chama `open({url})` e a própria janela faz `window.open(url, '_blank', 'noopener,noreferrer')`, sem conferir o esquema. Na demonstração: o link segue nativo, com `target="_blank"` e `rel="noopener"`. Pastas e "mostrar na pasta" quem abre é o agente, no gerenciador de arquivos.
R6. Abrir a pasta de um programa ou de um app do Mac mostra o arquivo na pasta, sem rodar.
R7. PWA: manifesto `standalone` (também em `display_override`), `lang` `pt-BR`, ícones de 192 e 512 e um de 512 `maskable`. "Instalar como app" aparece na barra lateral quando o navegador oferece e a janela ainda não é o app instalado.
R8. O service worker só é registrado em `127.0.0.1` ou `localhost`, e não na demonstração.
R9. O service worker guarda `/`, o manifesto, o ícone e os `/assets/`. Nunca guarda `/api/`, `/entrar` nem `/saude`. Ignora pedidos que não são `GET` e os de outra origem.
R10. Navegação: rede primeiro; sem rede, a página guardada. A cada página nova guardada, apaga os `/assets/` que o HTML não cita.
R11. Sem o agente (falha de rede no `boot`), a janela mostra "O agente está desligado". Sem sessão (401), "Entre pelo atalho". Outro erro, "Algo deu errado". Sempre com o comando `specialist-gerenciador abrir` e "Tentar de novo", que recarrega a página.
R12. Essa tela não usa React e escolhe o idioma pelo navegador: português se algum idioma começa por `pt`, senão inglês.
R13. A janela recebe eventos por SSE. Se a conexão cai, aparece a faixa "Sem conexão com o agente. Tentando de novo...". Quando o agente volta (evento `pronto`), a página recarrega.
R14. Atalhos: `Esc` fecha o modal ou, sem modal, a gaveta. `Ctrl/Cmd+F` foca a busca da tela (`main input[data-search]`); sem esse campo, a busca do navegador abre.
R15. Menu lateral: Instalados, Na web, Descobrir, Packs, Uso, Fila, Meu PC, Ajustes. Instalados mostra o número de atualizações (ou o total); Fila mostra as tarefas ativas.
R16. Rodapé lateral: "Apoiar" (`<site>/apoie`), "Cursos" (`<site>/#cursos`, só se o feed traz `cursos`) e "Site". Sem anúncio.
R17. Trocar de tela volta a rolagem para o topo.
R18. A tela sem agente põe o título `Specialist Agent` e manda abrir pelo atalho do computador (menu Iniciar, Aplicativos ou Launchpad).
R19. O service worker novo assume na hora (`skipWaiting` e `clients.claim`) e, ao ativar, apaga os caches de outro nome.
R20. Toda navegação bem-sucedida, em qualquer caminho, grava o HTML na chave `/`. Sem rede, qualquer caminho recebe esse `/`.
R21. A conexão SSE só abre no primeiro `api.on()`, que o `App` faz ao montar, depois do `boot`.
R22. Depois de uma queda, qualquer `pronto` recarrega a página. A versão que o `pronto` traz não é lida.
R23. O evento `appinstalled` esconde "Instalar como app". Depois de `instalarComoApp`, o convite é descartado, mesmo se a pessoa recusar.
R24. Na demonstração, `open` só abre URL `http:` ou `https:`, com `noopener`.

## Arquivos

- `apps/gerenciador/src/agente/sistema.ts:37` — URLs permitidas (`:57` navegadores com modo app, `:210` abrir a janela)
- `apps/gerenciador/src/interface/src/main.tsx:46` — registra o SW e decide entre o `App` e a tela sem agente
- `apps/gerenciador/src/interface/public/sw.js:3` — service worker
- `apps/gerenciador/src/interface/public/manifest.webmanifest` — manifesto
- `apps/gerenciador/src/interface/src/pwa.ts:16` — convite de instalar e registro; botão em `apps/gerenciador/src/interface/src/features/shell/InstalarApp.tsx`
- `apps/gerenciador/src/interface/src/tela-sem-agente.ts:20` — tela sem agente
- `apps/gerenciador/src/interface/src/api/http.ts:108` — SSE, recarregar e `open`; servidor em `apps/gerenciador/src/agente/servidor.ts:273` e `apps/gerenciador/src/agente/eventos.ts:31`
- `apps/gerenciador/src/interface/src/components/ExternalLink.tsx:12` — links para fora; demonstração em `apps/gerenciador/src/interface/src/api/demo/index.ts:146`
- `apps/gerenciador/src/interface/src/App.tsx:27` — atalhos
- `apps/gerenciador/src/interface/src/features/shell/Sidebar.tsx:11` — menu; `Layout.tsx` (rolagem e faixa), `ConexaoAgente.tsx` (faixa), `SideFoot.tsx` (rodapé)

## Testes

- `apps/gerenciador/tests/agente/agente.test.ts` — só endereços da web, janela de app no padrão do Windows, pasta de programa sem rodar.
- `apps/gerenciador/tests/interface/app.test.tsx` — cada tela do menu abre; `Esc` fecha a gaveta.
- PWA, service worker, tela sem agente, `ExternalLink` e SSE no cliente não têm teste.

## Falhas conhecidas

- No app, `window.open` recebe a URL sem conferir o esquema. As URLs vêm do catálogo e do feed. `apps/gerenciador/src/interface/src/api/http.ts:139`
- Com 401 no SSE, a faixa "Tentando de novo" fica para sempre. O servidor responde 401 em `/api/eventos` sem sessão (`apps/gerenciador/src/agente/servidor.ts:273`), e o `EventSource` não reconecta depois de resposta que não é 200. `apps/gerenciador/src/interface/src/api/http.ts:115`
- A faixa só some recarregando a página: `EVENTO_CONEXAO` só é disparado com `detail: true`, embora o comentário fale em `false` quando volta. `apps/gerenciador/src/interface/src/api/http.ts:118`
- O comentário diz que, no app, o link abre "no navegador do sistema". Na verdade abre com `window.open` da própria janela. `apps/gerenciador/src/interface/src/components/ExternalLink.tsx:11`
- No Firefox e no Safari não há modo app nem PWA: a janela abre como aba comum. `apps/gerenciador/src/agente/sistema.ts:57`
