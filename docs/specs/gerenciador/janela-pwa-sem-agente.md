# Janela de app, PWA e tela sem agente

> Estado: pronto · Área: gerenciador

## O que faz

A janela é uma página do navegador que o agente serve. Ela abre em modo "app" (sem barra de endereço), pode ser instalada como PWA e continua abrindo com o agente desligado, quando mostra como ligar de novo.

## Regras

R1. Abrir a janela: `--app=<url> --window-size=1280,840` no Chrome, Edge ou Brave (e Chromium no Mac e no Linux).
R2. No Windows, usa o navegador padrão se for Chrome, Edge ou Brave; senão, o Edge. No Mac e no Linux, o primeiro da lista que existir.
R3. Sem nenhum desses navegadores, abre a URL no navegador padrão.
R4. Só abre URL `http:` ou `https:`. A única exceção é `ms-settings:appsfeatures`, no Windows.
R5. Links para fora (`ExternalLink`) abrem em aba nova, com `noopener,noreferrer`. Pastas quem abre é o agente, no gerenciador de arquivos.
R6. Abrir a pasta de um programa ou de um app do Mac mostra o arquivo na pasta, sem rodar.
R7. PWA: manifesto `standalone`, ícones de 192 e 512. "Instalar como app" aparece na barra lateral quando o navegador oferece e a janela ainda não é o app instalado.
R8. O service worker só é registrado em `127.0.0.1` ou `localhost`, e não na demonstração.
R9. O service worker guarda `/`, o manifesto, o ícone e os `/assets/`. Nunca guarda `/api/`, `/entrar` nem `/saude`.
R10. Navegação: rede primeiro; sem rede, a página guardada. A cada página nova guardada, apaga os `/assets/` que o HTML não cita.
R11. Sem o agente (falha de rede no `boot`), a janela mostra "O agente está desligado". Sem sessão (401), "Entre pelo atalho". Outro erro, "Algo deu errado". Sempre com o comando `specialist-agent abrir` e "Tentar de novo".
R12. Essa tela não usa React e escolhe o idioma pelo navegador.
R13. A janela recebe eventos por SSE. Se a conexão cai, aparece a faixa "Sem conexão com o agente". Quando o agente volta (evento `pronto`), a página recarrega.
R14. Atalhos: `Esc` fecha o modal ou a gaveta; `Ctrl/Cmd+F` foca a busca da tela.
R15. Menu lateral: Instalados, Na web, Descobrir, Packs, Uso, Fila, Meu PC, Ajustes. Instalados mostra o número de atualizações (ou o total); Fila mostra as tarefas ativas.
R16. Rodapé lateral: "Apoiar" (`<site>/apoie`), "Cursos" (`<site>/#cursos`, só se o feed traz `cursos`) e "Site". Sem anúncio.
R17. Trocar de tela volta a rolagem para o topo.

## Arquivos

- `apps/gerenciador/src/agente/sistema.ts:57` — navegadores com modo app
- `apps/gerenciador/src/agente/sistema.ts:210` — abrir a janela
- `apps/gerenciador/src/agente/sistema.ts:37` — URLs permitidas
- `apps/gerenciador/src/interface/public/sw.js:3` — service worker
- `apps/gerenciador/src/interface/public/manifest.webmanifest` — manifesto
- `apps/gerenciador/src/interface/src/pwa.ts:16` — convite de instalar e registro
- `apps/gerenciador/src/interface/src/tela-sem-agente.ts:20` — tela sem agente
- `apps/gerenciador/src/interface/src/api/http.ts:108` — SSE e recarregar
- `apps/gerenciador/src/interface/src/App.tsx:27` — atalhos
- `apps/gerenciador/src/interface/src/features/shell/Sidebar.tsx:11` — menu

## Testes

- `apps/gerenciador/tests/agente/agente.test.ts` — só endereços da web, janela de app no padrão do Windows, pasta de programa sem rodar.
- `apps/gerenciador/tests/interface/app.test.tsx` — cada tela do menu abre; `Esc` fecha a gaveta.
- PWA, service worker, tela sem agente e SSE no cliente não têm teste.

## Falhas conhecidas

- As fontes ficam em `/assets/` e são citadas pelo CSS, não pelo HTML. A limpeza do service worker as apaga do cache a cada navegação; sem rede, a janela abre sem as fontes. `apps/gerenciador/src/interface/public/sw.js:21`
- `window.open` recebe a URL sem conferir o esquema. As URLs vêm do catálogo e do feed. `apps/gerenciador/src/interface/src/api/http.ts:139`
- Com 401 no SSE, o navegador não reconecta e a faixa "tentando de novo" fica para sempre. `apps/gerenciador/src/interface/src/api/http.ts:115` (suspeita)
- No Firefox e no Safari não há modo app nem PWA: a janela abre como aba comum.
