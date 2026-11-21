# Segurança do catálogo

> Estado: parcial · Área: operação

## O que faz

Dá um selo a cada item (`ok`, `atencao`, `risco`) a partir de 8 checagens no build, de uma leitura diária do código e das instruções, e da conferência dos pacotes que o item roda por `npx` ou `uvx`. Item em `risco` só instala com o aviso de uso avançado aceito e sai dos packs comuns. O selo diz "analisado", nunca "seguro": leitura por padrões não pega ataque bem escrito.

## Regras

R1. O selo é o pior achado: algum `risco` dá `risco`; algum `atencao` dá `atencao`; senão `ok`. Achado `info` não muda o selo.
R2. A revisão manual em `data/seguranca-revisao.json` (`{ itemId: { nivel, nota, notaEn } }`) vale por cima do robô, no selo e na trava da R14.
R3. As 8 checagens (`true`, `false` ou `null` = não conferido): `origem` (R16); `licenca` (lista de licenças abertas; sem licença dá `false`, ou `null` se oficial); `manutencao` (`false` se arquivado ou sem push há mais de 365 dias; `null` sem data); `popular` (estrelas ≥ `config.curadoria.limiteEstrelas`, hoje 500); `comunidade` (3 contribuidores); `oficial` (`true` ou `null`, nunca `false`); `comandos` (`false` com `curl|wget … | sh` ou `irm|iwr … | iex` de site alheio, `sudo` ou apagar `~`, `$HOME`, `/`, `C:\`, `%USERPROFILE%`); `conteudo` (`false` se a varredura guardou achado acima de `info`, inclusive de pacote; `null` sem varredura ou com erro).
R4. A varredura lê os tipos `plugin`, `mod`, `skill` e `mcp`: clone raso do HEAD (até 180 s), arquivos até 300 KB, no máximo 1.500 arquivos e 12 achados por repositório, os mais graves primeiro. Achado `info` entra uma vez por tipo no repositório; `atencao` e `risco`, uma vez por arquivo.
R5. Repositório com o mesmo commit, a mesma `VERSAO_REGRAS` e sem erro é pulado. Mudar uma regra sobe `VERSAO_REGRAS` e refaz tudo. `--forcar` varre tudo; `--so a,b` só esses ids.
R6. Se o clone falha e havia resultado sem erro, o resultado anterior fica (`scripts/seguranca.mjs:195`). Sem resultado anterior, grava `{ verificadoEm, erro: "clone" }`.
R7. Instruções (`SKILL.md`, `CLAUDE.md`, `AGENTS.md`, `.md` em `agents/`, `commands/`, `skills/`, `.claude/`):

- `injecao` (atenção): frases fixas que mandam ignorar as instruções. Frase entre aspas não conta.
- `texto-oculto`: inversão de direção ou tags Unicode (risco); três ou mais caracteres de largura zero seguidos (atenção). Bandeira de região não conta.
- `instrucao-escondida` (atenção): comentário HTML com ordem para o modelo (esconder algo do usuário, baixar, decodificar).
- `credenciais` (atenção): manda ler chave ou senha. Frase que proíbe não conta.
- `comando-ao-carregar`: `` !`cmd` `` roda ao carregar a skill (info); com rede, chave ou `rm` (atenção).

R8. Instruções e configuração (`hooks/hooks.json`, `.claude-plugin/plugin.json`, `.mcp.json`): `baixa-e-executa`, só com endereço de verdade na linha e sem frase que proíbe. Instalador conhecido ou endereço de casa (R16) é `info`; de outro site, atenção. Plugin com `hooks/hooks.json` ou `plugin.json` com `"hooks"` ganha `hooks` (info).
R9. Código (`.sh .bash .zsh .ps1 .psm1 .bat .cmd .py .js .mjs .cjs .ts`, fora de `node_modules`, `dist`, `build`, `vendor`, `test(s)`, `__tests__`, `example(s)`, `fixtures`, `doc(s)` e `.github`) e configuração: `credenciais` (atenção, só na linha que lê o arquivo: `cat`, `readFile`, `open(`, `cp`…), `envia-dados` (risco), `apaga-arquivos` (risco), `ofuscado` (risco), `telemetria` (info). Linha de comentário não conta. `.tsx` e `.jsx` não são lidos.
R10. Pacotes: os de `npx`, `bunx`, `pnpm dlx` e `uvx` nos comandos de instalação de todo item do catálogo e nos `mcpServers` de `.mcp.json`, `hooks/hooks.json` e `.claude-plugin/plugin.json` varridos. Caminho local fica de fora; endereço git fica de fora no `uvx --from`.
R11. A cada rodada, mesmo sem commit novo, até 20 pacotes por repositório são conferidos no registro (npm, PyPI) e no OSV, na versão fixada ou na última:

- `pacote-inexistente` (risco): o nome não existe no registro.
- `pacote-malicioso` (risco): aviso `MAL-` no OSV.
- `pacote-vulneravel` (atenção): outra falha conhecida; guarda até 5 ids.
- `pacote-recente`: pacote criado há menos de 30 dias (atenção); versão de menos de 7 dias (info).

R12. Registro ou OSV sem resposta em 15 s não marca nada nesta rodada. `SA_NO_NET=1` pula os pacotes.
R13. Resultado em `data/seguranca.json`, por repositório: `verificadoEm`, `commit` (12 hex), `regras`, `achados` e `pacotes`, ou `erro`. O catálogo público sai sem `trecho` e sem `linha`; sem varredura, `verificadoEm` é a data das estatísticas. Item de outro tipo (programa, biblioteca) leva ao selo só os achados de pacote.
R14. No build, item com selo efetivo `risco` ganha `avancado: 1` e o aviso padrão de risco; item que já era avançado fica com o aviso dele. O item sai dos packs que não são de uso avançado quando sobra outro item no pack. Site, gerenciador e terminal pedem o aceite para item avançado.
R15. `--falhar-em-risco` não grava: monta o selo e sai com erro se houver item em risco. Roda no pull request que mexe em `data/catalogo.json`, `data/seguranca-revisao.json`, `scripts/seguranca*.mjs` ou `scripts/catalogo-publico.mjs`, depois de `tests/test-seguranca.mjs`.
R16. Achados do build: `script-internet` (info de casa; atenção de outro site), `sudo` (atenção), `apaga-arquivos` (risco), `sem-licenca` (atenção; info se oficial), `nao-comercial` (info), `arquivado` (risco), `parado` (atenção) e `novo` (atenção: não oficial abaixo do limite de estrelas). É de casa o domínio com o nome do dono ou do projeto, `<dono>.github.io` e `github.com` ou `raw.githubusercontent.com` do dono ou de `anthropics`; `origem` também aceita `marketplace add` do dono ou de `anthropics` e `@claude-plugins-official`.
R17. A rodada agendada (todo dia, 07:37 UTC) só roda com a variável `SA_AUTOMACAO=ligada`; a manual (`workflow_dispatch`) roda sempre. As duas varrem, rodam `scripts/build.mjs` e fazem commit e push de `data/seguranca.json` e `catalog/`.

## Arquivos

- `scripts/seguranca-regras.mjs` — `checarInstalacao`, `montarSeg`, `varrerArquivo`, `pacotesDe`, `pacotesDoArquivo`, `achadosDePacote`, `achadosDeHooks`
- `scripts/seguranca.mjs` — `varrerRepo`, `consultarPacote`, `conferirPacotes`, `conferir`
- `scripts/catalogo-publico.mjs` — `seloDe`, `travarRisco`, `nivelEfetivo`, `semRisco`
- `.github/workflows/seguranca.yml` — rodada agendada ou manual (grava) e pull request (recusa risco)
- `apps/web/src/lib/i18n/textos/seguranca.ts`, `apps/gerenciador/src/interface/src/i18n/*/base.ts` (chave `sega.<id>`) — texto de cada achado

## Testes

- `tests/test-seguranca.mjs` — regras de instalação, instruções, baixar e rodar, pacotes, trava de risco (pack com mais de um item), selo
- `apps/web/test/textos.test.ts` — os 22 ids de `apps/web/src/lib/i18n/seg-ids.ts` têm texto no site

## Falhas conhecidas

- Erro de rede apaga alerta de pacote: `conferirPacotes` troca os achados de pacote pelos da rodada (`scripts/seguranca.mjs:150-151`), e sem resposta não volta nenhum (`:63`, `:71`, `:81`). Com `SA_NO_NET=1`, o repositório varrido de novo também perde os achados de pacote (`:199`).
- Repositório com erro de clone e sem resultado anterior perde os achados de pacote (`scripts/seguranca.mjs:149`), e o selo não usa `dePacotes` quando há `conteudo` com erro (`scripts/catalogo-publico.mjs:17`).
- O `npx` não tira endereço git: `npx -y github:dono/repo` vira `npm:github` e `npx git+https://…` vira `npm:git` (`scripts/seguranca-regras.mjs:257`).
- Pack com todos os itens em risco fica inteiro, com os itens em risco (`scripts/catalogo-publico.mjs:61`).
- suspeita: item já avançado e em risco não mostra o aviso padrão de risco (`scripts/catalogo-publico.mjs:30`).
- O teste de textos compara com uma cópia feita à mão dos ids (`apps/web/src/lib/i18n/seg-ids.ts`), não com `NIVEL_ACHADO`; nenhum teste confere as chaves `sega.<id>` do gerenciador.
- O `commit` varrido não é o instalado: a instalação pega o HEAD do dia. Veja `planejado/seguranca-fase-2.md`.
- O agente não confere a marca "li os avisos": quem chama `install` com a chave da janela instala item avançado (`apps/gerenciador/src/agente/rpc.ts:125`).
- Falta spec dos limites de operação: 3 varreduras em paralelo e 30 s no `ls-remote` e em cada `cat-file` (`scripts/seguranca.mjs:87`, `:113`, `:205`).
- Não verificado: injeção de prompt em linguagem natural, o que o script de um hook faz além dos padrões, typosquatting, segredos, mudança de dono, assinatura e proveniência dos pacotes, OpenSSF Scorecard.
- Não lidos: código de `app`, `lib` e `cli`; arquivos acima de 300 KB; binários; `.rb`, `.go`, `.rs`, `.php`; `postinstall`.
- Só a primeira ocorrência de cada padrão por arquivo é registrada.
