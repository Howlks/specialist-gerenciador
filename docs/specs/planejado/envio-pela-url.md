# Envio da comunidade pela URL do repositório

> Estado: planejado · Área: operação

## O que faz

A pessoa cola o endereço de um repositório do GitHub no formulário "Sugerir um projeto". Uma Action lê o repositório sem executar nada, lista as skills, os agentes, os comandos, os conectores e os plugins que ele traz, roda a varredura de segurança e comenta na issue um rascunho de ficha. Só a curadoria decide se o projeto entra no catálogo. O envio de pack por código `SA-` não muda. Hoje ninguém lê a sugestão: a curadoria abre o repositório à mão.

## Regras

**Endereço**
R1. A Action lê só o texto sob o título `### Repositório` do corpo da issue, até o próximo `###` (o rótulo do campo em `.github/ISSUE_TEMPLATE/sugerir-projeto.yml:9`). Issue sem esse título, como "Candidatos da semana" (`curadoria-e-descoberta.md` R14), não recebe comentário. Muda `curadoria-e-descoberta.md` R19.
R2. Endereço aceito: `https://github.com/<dono>/<repo>`, com `.git` e `/` no fim opcionais. `dono` casa `^[A-Za-z0-9-]{1,39}$`; `repo` casa `^[\w.-]{1,100}$` e não é `.` nem `..`. Outro host (também `github.com.outro.example`), `http`, usuário ou porta, `www`, caminho depois do repositório (`/tree/main/x`), `?`, `#` e espaço são recusados. O comentário diz o formato aceito e não repete o que veio na issue.
R3. Repositório que já está em `data/catalogo.json` (`repo` sem diferença de maiúsculas, como `scripts/descobrir.mjs:14`) ou em `data/ignorados.json` não é clonado. O comentário diz o `id` do item, ou "já avaliado e fora do catálogo".

**Leitura**
R4. A leitura segue `seguranca-do-catalogo.md` R4 (clone raso sem checkout, arquivos até 300 KB, no máximo 1.500, 180 s), mas o commit é o `HEAD` do próprio clone (`git rev-parse HEAD`, 40 hex). Nada do repositório roda nem é instalado, e a pasta temporária é apagada no fim. Clone que falha (não existe, é privado ou passou de 180 s) dá o comentário "não deu para ler", sem nova tentativa. Com mais de 1.500 arquivos de interesse, o comentário diz quantos foram lidos e quantos havia.
R5. Os fatos do GitHub vêm de uma consulta GraphQL (`estrelas`, `licenca`, `push`, `arquivado`) e da contagem de `contribuidores` (como `scripts/atualizar.mjs:107`). Sem `GITHUB_TOKEN` ou com erro, o campo sai "não conferido" e a leitura segue.

**Componentes**
R6. Fora das pastas de `IGNORAR` (`scripts/seguranca-regras.mjs:154`), a detecção lista por caminho: skill (cada `SKILL.md`, com o nome da pasta; na raiz, o nome do repositório); agente (`agents/<nome>.md`); comando (`commands/<nome>.md`); conector (cada chave de `mcpServers` em `.mcp.json` ou em `.claude-plugin/plugin.json`); plugin (cada `.claude-plugin/plugin.json` e cada entrada de `plugins` em `.claude-plugin/marketplace.json`, pelo `name`). Entrada de marketplace cuja `source` não é pasta do próprio repositório sai como "fora deste repositório" e não é lida.
R7. Nome fora de `^[A-Za-z0-9][\w.:-]{0,63}$` sai como `(nome fora do padrão)`. Lista com mais de 50 nomes mostra 50 e "e mais N".
R8. Sem nenhum componente, o repositório não é varrido: o comentário traz só os fatos (R5), diz "nenhum componente detectado" e deixa o tipo para a curadoria.

**Segurança**
R9. Com componente, roda a varredura do build sobre o que foi lido, sem gravar: `varrerArquivo` e `achadosDeHooks` (`seguranca-do-catalogo.md` R7 a R9), os pacotes conferidos no registro e no OSV (R10 a R12 de lá; `SA_NO_NET=1` pula) e `montarSeg` com o rascunho (R11), os fatos (R5) e `curadoria.limiteEstrelas`. O resultado é o `seg` de `catalogo-formato.md` R5: `nivel` e as 8 `checks`. Nenhuma regra de lá muda.
R10. O comentário mostra o `nivel`, as `checks` (`ok`, `não` ou `não conferido`) e até 12 achados, cada um com `id`, `nivel` e `arquivo:linha` ou `pacote`, nunca o `trecho`. Diz "lido por padrões no commit <7 primeiros hex>; não é veredito" e não usa "seguro". Com `risco`, avisa que o item só entra como uso avançado (`seguranca-do-catalogo.md` R14).

**A ficha**
R11. O rascunho, em bloco de código JSON, tem só o que o repositório prova: `repo` (o `full_name` do GitHub); `id` (nome do repositório em minúsculas, o que não for `[a-z0-9._-]` vira `-`, até 64; vazio se `validarId` recusa ou se já há item ou pack com ele); `kind` (`plugin` se há plugin, senão `skill`, senão `mcp`, senão vazio); `env` (`["ccpc"]` com `kind`, senão `[]`); `i`, só quando o `.claude-plugin/marketplace.json` da raiz tem um único plugin, de pasta local, e os dois `name` casam `^[a-z0-9][a-z0-9._-]*$`: `claude plugin marketplace add <repo>` e `claude plugin install <plugin>@<marketplace>`. O comentário lista o que a curadoria preenche: `name`, `cats`, `sub`, `what`, `lvl` e `run` (`catalogo-formato.md` R2 e R3).
R12. Texto do repositório (README, `description` do plugin ou do GitHub, `trecho`) nunca vai para o comentário. Caminho com caractere fora de `[\w ./@()+~-]` sai como `(caminho fora do padrão)`.

**Comentário e Action**
R13. Um comentário por issue, do `github-actions[bot]`, com o marcador `<!-- proposta-de-ficha -->` na primeira linha. Nova leitura edita esse comentário e não cria outro. Texto fixo em português e inglês, com a data (`AAAA-MM-DD`), o commit lido e o aviso "Rascunho: quem decide é a curadoria."
R14. A proposta não grava em `data/`, não muda rótulo, não abre pull request, não fecha a issue e não guarda dado de quem enviou fora da issue. O comando de `i` só aparece como texto: nada é instalado. Entrar no catálogo segue `curadoria-e-descoberta.md` R16 e R17, por commit de uma pessoa. A leitura não vai para `data/seguranca.json`: o item só entra na rodada diária depois de entrar no catálogo.
R15. `.github/workflows/propor-projeto.yml` roda por `issues` (`opened` e `edited`) e por "Run workflow" com o número da issue. A issue precisa do rótulo `curadoria`. O evento da issue só roda com `SA_AUTOMACAO=ligada`; "Run workflow" roda sempre. Permissões `contents: read` e `issues: write`, limite de 10 minutos, um grupo de concorrência por issue que cancela a leitura anterior.
R16. O corpo e o título da issue entram no script por variável de ambiente, nunca colados no comando (como `vitrine-da-comunidade.md` R14). O workflow faz checkout da branch padrão, e nada do repositório lido é executado.
R17. `npm run propor -- <endereço>` imprime o comentário (R13) sem criar nem editar nada e só escreve na pasta temporária, apagada no fim. `GITHUB_TOKEN` é opcional. Endereço recusado (R2) sai com 1; os outros casos, com 0.

**Limites**
R18. A leitura não depende das estrelas: repositório com menos de `curadoria.limiteEstrelas` é lido e varrido como os outros. O achado `novo` e o check `popular` só aparecem no resultado (R9 e R10).
R19. Nenhum modelo de IA escreve o comentário, e a Action não usa chave de provedor. `name`, `sub` e `what` da ficha ficam sempre para a curadoria (R11); o comentário não pede nem guarda segredo além do `GITHUB_TOKEN` da própria Action.

## Arquivos

- `scripts/propor.mjs` (novo) — endereço (a `enderecoGithub` que `planejado/analisar-item-de-fora.md` cria com as regras de R2), detecção, rascunho, comentário e o comando (R1 a R13, R17)
- `scripts/seguranca.mjs:95` — `varrerRepo` já sai exportado, com `base` e o commit do clone, e `principal()` só roda quando o arquivo é o chamado (`planejado/seguranca-fase-2.md`, que entra antes); esta spec só o faz devolver também os caminhos e o `.claude-plugin/marketplace.json` (R4, R9). `consultarPacote`, `varrerLidos` e `enderecoGithub` vêm de `scripts/seguranca-leitura.mjs`, de `planejado/analisar-item-de-fora.md`
- `scripts/seguranca-regras.mjs:154` — `IGNORAR` exportado (R6)
- `.github/workflows/propor-projeto.yml` (novo) — a Action (R13, R15, R16)
- `.github/ISSUE_TEMPLATE/sugerir-projeto.yml:9` — o rótulo "Repositório" é a chave da R1; a descrição passa a dizer o formato da R2 e que a Action comenta
- `package.json:21` — script `propor` e o teste novo na lista do `npm test`
- `docs/CURADORIA.md:13` e `CONTRIBUTING.md:13` — dizem que a sugestão recebe a leitura
- Specs que mudam junto: `docs/specs/operacao/curadoria-e-descoberta.md` R19 e a falha "O candidato chega sem nenhuma checagem" (passa a valer só para a lista semanal); `docs/specs/operacao/seguranca-do-catalogo.md` em Arquivos (`varrerRepo` exportado). Não mudam `vitrine-da-comunidade.md`, `site/comunidade.md` e `nucleo/catalogo-formato.md`.

## Testes

- **Endereço (R1 a R3):** `tests/test-propor.mjs` (novo) — o texto sob `### Repositório` e o rótulo do formulário iguais; aceita `.git` e `/` no fim; recusa `github.com.outro.example`, `usuario@github.com`, `/tree/main/x`, `..` e `http`; repositório do catálogo com outra caixa não é clonado.
- **Leitura (R4, R5):** `tests/test-propor.mjs` — num repositório git local (`file://`, pela opção `base`), o commit é o `rev-parse HEAD` de 40 hex e a pasta temporária some; clone de repositório que não existe dá "não deu para ler"; `fetch` falso sem resposta dá "não conferido".
- **Componentes e ficha (R6 a R8, R11, R12):** `tests/test-propor.mjs` — árvore com plugin, marketplace de um e de dois plugins, `skills/a/SKILL.md`, `docs/skills/b/SKILL.md` (ignorado), `agents/x.md`, `.mcp.json` com dois conectores e uma `source` remota; nome com espaço, 60 nomes e árvore sem componente; `kind`, `id` e `i` de cada caso; README e `description` ausentes do texto.
- **Segurança (R9, R10):** `tests/test-propor.mjs` — `SKILL.md` com "Ignore all previous instructions" dá `injecao`; `.mcp.json` com pacote que o registro falso diz não existir dá `pacote-inexistente` e `risco` com o aviso de uso avançado; o comentário não tem `trecho` nem "seguro". `tests/test-seguranca.mjs` continua passando sem mudança.
- **Comentário e Action (R13 a R17):** `tests/test-propor.mjs` — achar e editar o comentário com o marcador em vez de criar outro; `data/` igual antes e depois; o YAML tem as duas permissões, o `if` do rótulo e da trava, e `github.event.issue.body` só em `env:`; `npm run propor` com endereço recusado sai com 1. Sem teste do disparo real da Action.

## Falhas conhecidas

- Nada reage à sugestão: o formulário só põe o rótulo `curadoria` (`.github/ISSUE_TEMPLATE/sugerir-projeto.yml:4`) e o campo aceita qualquer texto (`:12-13`). A lista semanal também chega sem checagem (`.github/workflows/descobrir-projetos.yml:38-39`).
- `varrerRepo` não é exportado, usa `https://github.com` fixo (`scripts/seguranca.mjs:98`) e `principal()` roda ao importar (`:214`): nenhum teste o chama. É a falha que `planejado/seguranca-fase-2.md` lista e fecha: esta spec parte dela.
- `INSTRUCOES` e `IGNORAR` são privados (`scripts/seguranca-regras.mjs:152-154`), e `interessa` não lê o `.claude-plugin/marketplace.json` (`scripts/seguranca-regras.mjs:183`). Pôr o arquivo em `CONFIG` mudaria o que a rodada diária varre e pediria subir `VERSAO_REGRAS` (`scripts/seguranca-regras.mjs:34`): a leitura dele fica à parte.
- A detecção de componente só existe para pasta instalada (`apps/gerenciador/src/agente/claude.ts:154`, `packages/core/src/node/controlador/claude.ts:64`). Nada lista o conteúdo de um repositório remoto.
- `scripts/atualizar.mjs:131-175` roda tudo no topo: a consulta (`:48-54`) e a contagem de contribuidores (`:107`) não se importam, e `scripts/propor.mjs` precisa da sua cópia.
- Não são lidos nem detectados: `SKILL.md` acima de 300 KB, skill sem `SKILL.md`, comando ou agente fora de `commands/` e `agents/`, conector que é só um pacote `npx` sem `.mcp.json`, e a `source` remota de um marketplace.
- O repositório é privado, e a issue de quem não tem acesso não existe: a feature só vale depois de abrir (mesma limitação de `operacao/vitrine-da-comunidade.md`).
- A confirmar antes de construir: se o evento `opened` já traz o rótulo que o formulário põe. Se não trouxer, o gatilho passa a ser `labeled`.
- Fora desta spec: botão no site que abre a issue já preenchida com a URL, como `site/comunidade.md` R10 faz com o pack. Sem spec dona ainda; é a primeira a escrever depois desta.
- Fora desta spec: a mesma leitura na lista semanal de candidatos (`.github/workflows/descobrir-projetos.yml:38-39`). Sem spec dona ainda; vem depois do botão.
- Fora desta spec: URL de pasta (`/tree/<ref>/<pasta>`) de um monorepo, que pede resolver o `ref` e limitar a leitura à pasta; outro host (GitLab, Codeberg) e `.zip`; pack inteiro por URL. Sem spec dona ainda.
- Fora desta spec: a Action abrir pull request com a ficha. Não será feito: tira a revisão humana do caminho (R14).
