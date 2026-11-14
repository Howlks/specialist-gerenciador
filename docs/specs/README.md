# Specs

Uma spec por feature. Ela diz o que a feature faz, as regras que valem, onde está o código, que teste cobre e o que está quebrado. É a fonte da verdade do comportamento: os outros arquivos de `docs/` são guias de como fazer (publicar, curar, configurar a conta).

## Como usar

- **Antes de mexer numa feature:** leia só a spec dela. Não leia a pasta inteira.
- **Mudou o comportamento:** mude a spec no mesmo commit. Regra nova ganha número novo; regra que saiu é apagada.
- **Feature nova:** escreva a spec em `planejado/` antes do código. Quando o código entrar, mova para a pasta da área e troque o estado.
- **Achou um bug e não vai corrigir agora:** anote em "Falhas conhecidas", com `caminho:linha`.
- **Corrigiu:** tire da lista e cite o teste.

## Modelo

```
# <Nome da feature>

> Estado: pronto | parcial | planejado · Área: site | gerenciador | núcleo | operação

## O que faz          (2 a 4 linhas)
## Regras             (R1, R2…; cada uma dá para conferir num teste)
## Arquivos           (caminho:linha — papel)
## Testes             (caminho — o que cobre, ou "Sem teste.")
## Falhas conhecidas  (bug certo com caminho:linha; "suspeita" quando for)
```

Até umas 60 linhas. Passou disso, a feature é duas.

## Planejado, na ordem

1. [Correções antes de abrir](planejado/correcoes-antes-de-abrir.md) — perda de dados e confirmação.
2. [Segurança, fase 2](planejado/seguranca-fase-2.md) — instalar o commit analisado, dono, Scorecard, aviso a quem já tem.
3. [Instalar pela web](planejado/instalar-pela-web.md) — sem baixar nada, em cada IA.
4. [Conselheiro](planejado/conselheiro.md) — sugere o que ligar para a tarefa e cuida do orçamento de contexto.
5. [Mais IAs e manifesto do projeto](planejado/mais-ias-e-manifesto.md) — adaptadores novos e setup reproduzível.

## Site (`apps/web`)

- [Estado local do navegador](site/estado-local.md)
- [Rotas e exportação estática](site/rotas-e-exportacao.md)
- [Explorar e filtros](site/explorar-e-filtros.md)
- [Packs](site/packs.md)
- [Ache o seu pack](site/ache-o-seu-pack.md)
- [Gaveta do item](site/gaveta-do-item.md)
- [Prévia e vídeos de criadores](site/previa-e-videos.md) — parcial
- [Meu setup](site/meu-setup.md)
- [Código de setup e compartilhar](site/codigo-de-setup.md)
- [Scripts e .zip no navegador](site/scripts-e-zip.md) — parcial
- [Um clique (links `specialist-agent://`)](site/um-clique.md)
- [Instaladores (`instalar.ps1` e `instalar.sh`)](site/instaladores.md)
- [Meu PC e veredito](site/meu-pc.md)
- [Conta Google no site](site/conta-google.md) — parcial
- [Selo de segurança e selo de README](site/seguranca-e-selos.md) — parcial
- [Idioma](site/idioma.md)
- [Apoio (Pix e GitHub Sponsors)](site/apoio.md) — parcial
- [Comunidade](site/comunidade.md) — parcial
- [Páginas legais e termo](site/paginas-legais.md)
- [SEO](site/seo.md) — parcial
- [Modo manutenção](site/manutencao.md)

## Gerenciador (`apps/gerenciador`)

Agente local:

- [Servidor local e defesas de rede](gerenciador/servidor-local.md)
- [Sessão, código secreto e chave da janela](gerenciador/sessao-e-chave-da-janela.md)
- [Confirmação na janela](gerenciador/confirmacao-na-janela.md)
- [Pedidos externos](gerenciador/pedidos-externos.md)
- [Escanear o que está instalado](gerenciador/escanear-instalados.md)
- [Instalar, atualizar, ligar, desligar e remover](gerenciador/instalar-atualizar-ligar-remover.md)
- [Fila de tarefas](gerenciador/fila-de-tarefas.md)
- [Verificar atualizações e situação](gerenciador/verificar-atualizacoes.md)
- [Voltar versão, ignorar versão e novidades](gerenciador/voltar-ignorar-novidades.md)
- [Atualização do próprio agente](gerenciador/atualizacao-do-agente.md)
- [Catálogo e feed dentro do agente](gerenciador/catalogo-e-feed.md)
- [Na web (skills para o Claude.ai)](gerenciador/na-web.md)
- [Uso](gerenciador/uso.md)
- [Meu PC](gerenciador/meu-pc.md)
- [Ajustes](gerenciador/ajustes.md)
- [Conta Google](gerenciador/conta-google.md) — parcial
- [Registro (log)](gerenciador/registro.md)
- [Arquivos no disco](gerenciador/arquivos-no-disco.md)

Janela:

- [Janela de app, PWA e tela sem agente](gerenciador/janela-pwa-sem-agente.md)
- [Tela Instalados](gerenciador/tela-instalados.md)
- [Tela Descobrir](gerenciador/tela-descobrir.md)
- [Tela Packs](gerenciador/tela-packs.md)
- [Plano de instalação e uso avançado](gerenciador/plano-e-uso-avancado.md)
- [Gaveta de detalhes, segurança e mídia](gerenciador/gaveta-e-midia.md) — parcial
- [Demonstração e prévia da janela](gerenciador/demo-e-previa.md)

## Núcleo (`packages/core`, `packages/cli`, `packages/sync`, `plugins/`)

Catálogo e instalação:

- [Formato do catálogo](nucleo/catalogo-formato.md)
- [Catálogo: validar, normalizar, carregar e baixar](nucleo/catalogo-validar-baixar.md)
- [Filtros e busca do catálogo](nucleo/filtros-e-busca.md)
- [Códigos de setup](nucleo/codigos-de-setup.md)
- [Alvos e dependências](nucleo/alvos-e-dependencias.md)
- [Plano de instalação](nucleo/plano-de-instalacao.md)
- [Pré-requisitos](nucleo/pre-requisitos.md)
- [Hardware e veredito](nucleo/hardware-e-veredito.md)
- [Links specialist-agent://](nucleo/links-specialist-agent.md)
- [Mídia: prévia e vídeos de criadores](nucleo/midia.md) — parcial

Terminal e conector:

- [CLI: comandos e opções](nucleo/cli-comandos.md)
- [CLI: instalar](nucleo/cli-instalar.md)
- [CLI: abrir e agente](nucleo/cli-abrir-e-agente.md)
- [CLI: voltar](nucleo/cli-voltar.md)
- [CLI: pro](nucleo/cli-pro.md) — parcial
- [Conector MCP](nucleo/conector-mcp.md)
- [Plugin e marketplace do Claude Code](nucleo/plugin-e-marketplace.md) — parcial
- [Empacotamento do pacote npm](nucleo/empacotamento.md)

Controlador de contexto:

- [Medição de custo](nucleo/controlador-medicao-de-custo.md) — parcial
- [Biblioteca](nucleo/controlador-biblioteca.md)
- [Adaptadores (Claude Code, Cursor, Codex)](nucleo/controlador-adaptadores.md) — parcial
- [Perfis](nucleo/controlador-perfis.md)
- [Roteador e sugestão por tarefa](nucleo/controlador-roteador-e-sugestao.md) — parcial

Conta:

- [Perfil sincronizado e Drive](nucleo/perfil-sincronizado-e-drive.md)
- [Login com Google](nucleo/login-google.md) — parcial

## Operação (`scripts/`, `.github/`, `data/`)

- [Pipeline de dados](operacao/pipeline-de-dados.md)
- [Validação do catálogo](operacao/validacao-do-catalogo.md)
- [Atualização de estatísticas](operacao/atualizacao-de-estatisticas.md)
- [Segurança do catálogo](operacao/seguranca-do-catalogo.md) — parcial
- [Cadeia de suprimentos do próprio projeto](operacao/cadeia-de-suprimentos.md) — parcial
- [Curadoria e descoberta](operacao/curadoria-e-descoberta.md)
- [Vitrine da comunidade](operacao/vitrine-da-comunidade.md) — parcial
- [Versão e lançamento](operacao/versao-e-lancamento.md)
- [Publicação do site e modo manutenção](operacao/publicacao-do-site-e-manutencao.md) — parcial
- [Teste de instalação](operacao/teste-de-instalacao.md)
- [Travas, variáveis e segredos](operacao/travas-e-segredos.md) — parcial
