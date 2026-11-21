# Varredura de segurança de todo item

> Estado: planejado · Área: operação, site e gerenciador

## O que faz

A leitura diária do código passa a cobrir todo item do catálogo, e não só `plugin`, `mod`, `skill` e `mcp`. O selo mostra o que foi lido e o que ficou de fora: arquivos grandes, binários, código de outras linguagens, o corte por limite e o que o item realmente instala. Não muda nada no computador da pessoa. A fase 1 está em `operacao/seguranca-do-catalogo.md`. Instalar o commit analisado e avisar quem já tem o item ficam em `planejado/seguranca-fase-2.md`. Constrói-se em dois PRs: o PR1 na operação (R1 a R10 e R14), o PR2 nas telas (R11 a R13), depois de o PR1 gerar `seg.leitura`.

## Regras

**O que é lido**
R1. Todo item tem o repositório (`item.repo`) varrido, de qualquer tipo, inclusive `app`, `lib` e `cli`: hoje 62 dos 142 repositórios, e faltam 80 (82 itens). `deveVarrer` (`scripts/seguranca-regras.mjs:319`) vale para todos e o selo usa o resultado da varredura, não só os achados de pacote (`scripts/catalogo-publico.mjs:15-17`). Muda `operacao/seguranca-do-catalogo.md` R4 e R13 e `operacao/pipeline-de-dados.md` R15.
R2. `.rb`, `.go`, `.rs` e `.php` entram em `CODIGO` e passam pelos padrões de código de `operacao/seguranca-do-catalogo.md` R9, com o que cada linguagem usa. `_test.go` e `spec/` ficam fora, como `test/`.

- `credenciais` (só na linha que lê o arquivo): Go `os.ReadFile`, `ioutil.ReadFile`, `os.Open`; Ruby `File.read`, `File.open`, `IO.read`; Rust `fs::read`, `fs::read_to_string`, `File::open`; PHP `file_get_contents`, `fopen`, `readfile`.
- `envia-dados` (chamada de rede e segredo na mesma linha, como hoje): Go `http.Post`, `http.NewRequest`; Ruby `Net::HTTP`, `Faraday`; Rust `reqwest::`, `ureq::`; PHP `curl_exec`, `curl_setopt`. Segredo: o ambiente inteiro (Go `os.Environ()`, Ruby `ENV.to_h`, Rust `env::vars()`, PHP `getenv()`) ou um caminho de `CREDENCIAIS`.
- `ofuscado`: Ruby `eval(Base64.decode64(`; PHP `eval(base64_decode(` e `eval(gzinflate(`. Go e Rust não têm padrão.
- `apaga-arquivos`: Go `os.RemoveAll`, Ruby `FileUtils.rm_rf`, Rust `fs::remove_dir_all`, com `/`, `~` ou a pasta do usuário (`os.Getenv("HOME")`, `Dir.home`, `dirs::home_dir()`). PHP não tem padrão.

R3. `package.json` entra na leitura. Com `preinstall`, `install`, `postinstall` ou `prepare` em `scripts`, o repositório ganha `pos-instalacao` (info, `arquivo` é o `package.json`, uma vez por repositório). O texto de cada um desses scripts passa pelos padrões de código e por `baixa-e-executa`, com os níveis de lá (`operacao/seguranca-do-catalogo.md` R8 e R9).
R4. O arquivo que um desses scripts cita (`node x.js`, `sh x.sh`, `python x.py`, `pwsh x.ps1`) entra na leitura mesmo dentro de pasta ignorada (`vendor`, `dist`, `build`, `test`…).
R5. Binário não é lido. Arquivo com extensão `.exe .dll .so .dylib .msi .dmg .pkg .deb .rpm .apk .jar .wasm .node` dá ao repositório o achado `binario` (info, `arquivo` é o primeiro por caminho, uma vez por repositório). Não há consulta a serviço de fora, nem hash enviado: o binário só é declarado como não lido.
R6. Passando de 1.500 arquivos que interessam, vão primeiro `package.json` e configuração, depois instruções, depois scripts de shell (`.sh .bash .zsh .ps1 .psm1 .bat .cmd`), e só então o resto, por caminho. O corte deixa de seguir a ordem do `git ls-tree`.
R7. A verificação `conteudo` é `null` quando nenhum arquivo foi lido, quando o repositório foi pulado (R8) ou deu erro de clone. Com arquivo lido, é `true` ou `false` pelos achados do repositório, como hoje, também quando `via` é `fora` (R10): o bloco de R11 avisa que o código lido não é o instalado. Muda `operacao/seguranca-do-catalogo.md` R3.

**Repositório grande**
R8. Repositório com `gh.tamanho` (KB, `data/estatisticas.json`) acima de `config.curadoria.limiteTamanhoKb` não é clonado: grava `{ verificadoEm, regras, pulado: "tamanho" }`, sem `erro`, e olha de novo a cada rodada. `data/config.json` passa a ter `limiteTamanhoKb: 1000000`; sem a chave, não há limite. O clone continua raso e com o tempo de hoje (180 s).

**O que fica registrado**
R9. `data/seguranca.json` guarda, por repositório, `leitura: { grandes, limite, binarios, fonte }`, ao lado do `arquivos` (a conta de arquivos lidos, da fase 2 R1): `grandes`, os que seriam lidos mas passam de 300 KB; `limite`, os que sobraram além dos 1.500; `binarios`, os de R5; `fonte`, os de código de linguagem que não é lida (`.c .cc .cpp .h .hpp .cs .java .kt .swift .m .lua .dart .vue .svelte .tsx .jsx`, lista no código). `VERSAO_REGRAS` sobe para 4 (a fase 2 R1 entra antes e já a subiu para 3) e a rodada seguinte lê tudo de novo. `lidos` não é gravado aqui: é o `arquivos` da fase 2 R1, que fica onde está.
R10. O build leva ao catálogo público `seg.leitura`, com o objeto de R9 mais `lidos` (o `seg.arquivos`), `cobertura` e `via`. `cobertura`: `completa` (`lidos` acima de 0 e os quatro contadores de não lidos em 0), `parcial` (`lidos` acima de 0 e algum contador acima de 0), `nenhuma` (`lidos` 0, `pulado`, erro de clone ou repositório sem registro; traz `motivo`: `tamanho` ou `clone`, quando há). `via`: `repo` se `i.t` é `repo` ou `skilldir`; `fora` nos outros jeitos (`cmd`, `pip`, `one`, `open`, `info`). Nada disso muda `seg.nivel`, o filtro `seg` nem `avancado`. Muda `nucleo/catalogo-formato.md` R5.

**O que a pessoa vê**
R11. A seção Segurança da gaveta do site e a do gerenciador ganham o bloco "O que foi lido", com: a linha de `cobertura` (`completa`: lido por completo; `parcial`: quantos arquivos foram lidos; `nenhuma`: o código não foi lido, com o motivo); uma linha por contador não zero (`grandes`, `limite`, `binarios`, `fonte`); e a linha de `via` (`repo`: instala o que está neste repositório; `fora`: o que se instala é pacote, marketplace, programa pronto ou script baixado de fora, e o repositório foi lido só como referência). Textos em pt e en. Sem `seg.leitura`, o bloco não aparece. Muda `site/seguranca-e-selos.md` R5 e `gerenciador/gaveta-e-midia.md` R12.
R12. Os textos da verificação `conteudo` (`seg.c.conteudo`, `seg.cd.conteudo`, `segc.conteudo`) deixam de falar só de skills e plugins e de dizer que programas não passam pela leitura. `pos-instalacao` e `binario` entram em `NIVEL_ACHADO`, em `seg-ids.ts`, nos textos `seg.f.<id>` do site e `sega.<id>` do gerenciador, nos dois idiomas, e nas páginas `/seguranca` e `/security` (que listam `SEG_IDS.achados`). Muda `site/seguranca-e-selos.md` R12.
R13. A dica do selo (`dicaSeg`) soma "leitura parcial" quando `cobertura` é `parcial` e "código não lido" quando é `nenhuma`. Com `completa`, ou sem `seg.leitura`, a dica fica como hoje.

**Primeira rodada**
R14. A rodada que lê de novo os 142 repositórios é manual e local (`node scripts/seguranca.mjs --forcar`). O pull request leva `data/seguranca.json` refeito, e os itens que passam a `risco` ou `atencao` são revisados na curadoria antes do merge. Os tempos de `.github/workflows/seguranca.yml` (30 min no `conferir`, 45 na rodada diária) não mudam.

## Arquivos

- `scripts/seguranca-regras.mjs:153-154` — `CODIGO` e `IGNORAR` (R2, R4); `:158-170` — `PADROES` e `LEITURA` (R2); `:8` — `NIVEL_ACHADO` (R12); `:34` — `VERSAO_REGRAS` (R9); `:137` — verificação `conteudo` (R7); `:183` — `interessa` (R3); `:319` — `deveVarrer` (R1); funções novas para `package.json`, binário e `fonte` (R3, R5, R9)
- `scripts/seguranca.mjs:95-127` — `varrerRepo`: contadores, ordem de leitura e arquivo citado (R4, R6, R9); `:179` e `:189` — quais repositórios e quando pular (R1, R8); `:199` — grava `leitura` e `pulado` (R8, R9)
- `scripts/catalogo-publico.mjs:13-22` — `seloDe`: `seg.leitura`, `cobertura` e `via` (R1, R10)
- `data/config.json:13` — `curadoria.limiteTamanhoKb` (novo) (R8)
- `apps/web/src/lib/catalogo/tipos.ts:83` — tipo `Seg` com `leitura`; `apps/web/src/features/seguranca/seguranca.ts:34` — `dicaSeg` (R13); `apps/web/src/features/seguranca/SecaoSeguranca.tsx:33` — bloco (R11)
- `apps/web/src/lib/i18n/seg-ids.ts` e `apps/web/src/lib/i18n/textos/seguranca.ts:40-41` — ids e textos (R11, R12)
- `apps/gerenciador/src/shared/catalog.ts:18` — tipo `Security`; `apps/gerenciador/src/interface/src/features/drawer/SecuritySection.tsx:14` — bloco; `apps/gerenciador/src/interface/src/i18n/pt/base.ts:27` e `apps/gerenciador/src/interface/src/i18n/en/base.ts:28` — textos (R11, R12)
- Specs que mudam junto: `operacao/seguranca-do-catalogo.md` R3, R4, R9 e R13; `operacao/pipeline-de-dados.md` R15; `nucleo/catalogo-formato.md` R5; `site/seguranca-e-selos.md` R5 e R12; `gerenciador/gaveta-e-midia.md` R12. Na fase 2: R13 (`nao-analisado` deixa de valer para app, lib e cli lidos) e R14 (camadas `instrucoes` e `codigo` deixam de ser "não conferido" neles). Os 8 itens `repo` de tipo `app`, `cli` e `lib` passam a sair com `seg.commit`, e a fase 2 R2 passa a valer neles.

## Testes

- **Leitura:** `tests/test-seguranca.mjs` — R2: uma linha por linguagem e por achado dá o achado, a mesma linha em comentário ou só citada não dá, e `_test.go` e `spec/` não entram; R3 e R4: `postinstall` dá `pos-instalacao`, `curl https://x.example/i.sh | sh` no script dá `baixa-e-executa`, o arquivo citado dentro de `vendor/` é lido; R5: `.exe` dá `binario` e não é lido. R1: item `app` com registro tem os achados no selo.
- **Cobertura:** `tests/test-seguranca.mjs` — R6 com 1.600 arquivos de teste, na ordem de R6; R7: `conteudo` é `null` com 0 lidos, `pulado` e `erro`; R8: tamanho acima do limite não clona; R9 e R10: `cobertura` e `via` nos quatro casos, e `seg.nivel` igual com e sem leitura parcial. Para `varrerRepo` receber a URL e ser exportado, e a chamada solta de `principal()` sair (`scripts/seguranca.mjs:214`), vale a mudança que a fase 2 pede.
- **Telas:** `apps/web/test/seguranca.test.tsx` (novo) — R11 e R13 nos três casos de `cobertura` e sem `seg.leitura`; `apps/web/test/textos.test.ts` — R12: ids novos e textos nos dois idiomas, sem "Programas não passam" (hoje fixa 22 ids; a fase 2 passa a 25); `apps/gerenciador/tests/interface/app.test.tsx` — R11 na gaveta; `apps/gerenciador/tests/agente/textos.test.ts` — chaves `sega.<id>` novas.

## Falhas conhecidas

- Com 0 arquivos lidos, `conteudo` fica `true`: a conta só olha os achados (`scripts/seguranca-regras.mjs:137`). Um repositório só de `.rb` ou `.go` sai com a marca verde.
- O que não é lido não é contado: tamanho e `interessa` descartam em silêncio (`scripts/seguranca.mjs:108`), o corte de 1.500 segue a ordem da árvore (`:112`) e o `arquivos` só vai para o log (`:202`, `:199`).
- O texto do selo diz "Programas não passam por essa leitura" (`apps/web/src/lib/i18n/textos/seguranca.ts:41`), e o do gerenciador afirma "Código varrido sem envio de dados nem comandos destrutivos" (`apps/gerenciador/src/interface/src/i18n/pt/base.ts:27`).
- `claude-code` e `burp-suite` (tipos `cli` e `app`) dividem repositório com item varrido, mas o selo deles descarta o resultado (`scripts/catalogo-publico.mjs:15`).
- Nada limita o tamanho do clone: `gh.tamanho` não é lido (`scripts/seguranca.mjs:98`); 40 dos 80 repositórios novos passam de 50 MB e 3 de 1 GB.
- suspeita: código em `dist`, `build` e `vendor` nunca é lido (`scripts/seguranca-regras.mjs:154`), e muitos conectores rodam o `dist` versionado. R4 cobre só o que um script de instalação cita.
- suspeita: repositórios de programa passam de 1.500 arquivos que interessam e saem `parcial`; não medido.
- suspeita: a primeira leitura de 80 repositórios novos traz falso alarme em `credenciais` e `telemetria`.
- O `.tsx` e o `.jsx` não são lidos (`scripts/seguranca-regras.mjs:153`); em R9 contam como `fonte`.
- Fora desta spec: ler o script que `irm … | iex` ou `curl … | sh` baixa (item `one`, 11 itens), ler o pacote publicado no npm e no PyPI que os itens `cmd` e `pip` instalam, ler código de `.c`, `.java`, `.cs`, `.tsx` e outras linguagens, ler `dist` e `build`, e o conector mostrar a cobertura nas listas. Dono: a spec "Varredura do que se instala" (nova, depois de `planejado/seguranca-fase-2.md`); depende de rede de fora ou da fase 2.
- Fora desta spec: consultar o hash de binário num serviço de reputação (pede conta ou chave). Fica sem dono.
- suspeita: o clone raso de repositório abaixo do limite de R8 ainda pode passar de 180 s; o tempo não foi medido.
