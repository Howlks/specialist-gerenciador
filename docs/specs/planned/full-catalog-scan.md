# Security scan of every item

> Status: planned · Area: operations, site and manager

## What it does

The daily code read starts covering every catalog item, not only `plugin`, `mod`, `skill` and `mcp`. The seal shows what was read and what was left out: large files, binaries, code in other languages, the cut by limit and what the item really installs. It changes nothing on the user's computer. Phase 1 is in `operations/catalog-security.md`. Installing the analyzed commit and warning those who already have the item are in `planned/security-phase-2.md`. It is built in two PRs: PR1 in operations (R1 to R10 and R14), PR2 in the screens (R11 to R13), after PR1 produces `seg.leitura`.

## Rules

**What is read**
R1. Every item has its repository (`item.repo`) scanned, of any type, including `app`, `lib` and `cli`: today 62 of the 142 repositories, with 80 missing (82 items). `deveVarrer` (`scripts/seguranca-regras.mjs:319`) applies to all and the seal uses the scan result, not only the package findings (`scripts/catalogo-publico.mjs:15-17`). Changes `operations/catalog-security.md` R4 and R13 and `operations/data-pipeline.md` R15.
R2. `.rb`, `.go`, `.rs` and `.php` go into `CODIGO` and go through the code patterns of `operations/catalog-security.md` R9, with what each language uses. `_test.go` and `spec/` stay out, like `test/`.

- `credenciais` (only on the line that reads the file): Go `os.ReadFile`, `ioutil.ReadFile`, `os.Open`; Ruby `File.read`, `File.open`, `IO.read`; Rust `fs::read`, `fs::read_to_string`, `File::open`; PHP `file_get_contents`, `fopen`, `readfile`.
- `envia-dados` (network call and secret on the same line, as today): Go `http.Post`, `http.NewRequest`; Ruby `Net::HTTP`, `Faraday`; Rust `reqwest::`, `ureq::`; PHP `curl_exec`, `curl_setopt`. Secret: the whole environment (Go `os.Environ()`, Ruby `ENV.to_h`, Rust `env::vars()`, PHP `getenv()`) or a path from `CREDENCIAIS`.
- `ofuscado`: Ruby `eval(Base64.decode64(`; PHP `eval(base64_decode(` and `eval(gzinflate(`. Go and Rust have no pattern.
- `apaga-arquivos`: Go `os.RemoveAll`, Ruby `FileUtils.rm_rf`, Rust `fs::remove_dir_all`, with `/`, `~` or the home folder (`os.Getenv("HOME")`, `Dir.home`, `dirs::home_dir()`). PHP has no pattern.

R3. `package.json` goes into the read. With `preinstall`, `install`, `postinstall` or `prepare` in `scripts`, the repository gets `pos-instalacao` (info, `arquivo` is the `package.json`, once per repository). The text of each of these scripts goes through the code patterns and through `baixa-e-executa`, with the levels from there (`operations/catalog-security.md` R8 and R9).
R4. A file that one of these scripts cites (`node x.js`, `sh x.sh`, `python x.py`, `pwsh x.ps1`) goes into the read even inside an ignored folder (`vendor`, `dist`, `build`, `test`…).
R5. A binary is not read. A file with the extension `.exe .dll .so .dylib .msi .dmg .pkg .deb .rpm .apk .jar .wasm .node` gives the repository the finding `binario` (info, `arquivo` is the first by path, once per repository). There is no query to an outside service, and no hash is sent: the binary is only declared as not read.
R6. Past 1,500 relevant files, `package.json` and configuration go first, then instructions, then shell scripts (`.sh .bash .zsh .ps1 .psm1 .bat .cmd`), and only then the rest, by path. The cut stops following the `git ls-tree` order.
R7. The `conteudo` check is `null` when no file was read, when the repository was skipped (R8) or had a clone error. With a file read, it is `true` or `false` by the repository's findings, as today, also when `via` is `fora` (R10): the R11 block warns that the code read is not the code installed. Changes `operations/catalog-security.md` R3.

**Large repository**
R8. A repository with `gh.tamanho` (KB, `data/estatisticas.json`) above `config.curadoria.limiteTamanhoKb` is not cloned: it writes `{ verificadoEm, regras, pulado: "tamanho" }`, without `erro`, and looks again on every run. `data/config.json` gets `limiteTamanhoKb: 1000000`; without the key, there is no limit. The clone stays shallow and with today's timeout (180 s).

**What is recorded**
R9. `data/seguranca.json` keeps, per repository, `leitura: { grandes, limite, binarios, fonte }`, next to `arquivos` (the count of files read, from phase 2 R1): `grandes`, the ones that would be read but are over 300 KB; `limite`, the ones left over beyond the 1,500; `binarios`, the ones of R5; `fonte`, code files in a language that is not read (`.c .cc .cpp .h .hpp .cs .java .kt .swift .m .lua .dart .vue .svelte .tsx .jsx`, list in the code). `VERSAO_REGRAS` goes up to 4 (phase 2 R1 comes first and already took it to 3) and the next run reads everything again. `lidos` is not written here: it is the `arquivos` of phase 2 R1, which stays where it is.
R10. The build takes `seg.leitura` to the public catalog, with the R9 object plus `lidos` (the `seg.arquivos`), `cobertura` and `via`. `cobertura`: `completa` (`lidos` above 0 and the four not-read counters at 0), `parcial` (`lidos` above 0 and some counter above 0), `nenhuma` (`lidos` 0, `pulado`, clone error or repository with no record; carries `motivo`: `tamanho` or `clone`, when there is one). `via`: `repo` if `i.t` is `repo` or `skilldir`; `fora` for the other methods (`cmd`, `pip`, `one`, `open`, `info`). None of this changes `seg.nivel`, the `seg` filter or `avancado`. Changes `core/catalog-format.md` R5.

**What the user sees**
R11. The Security section of the site drawer and of the manager gains the "O que foi lido" block, with: the `cobertura` line (`completa`: read in full; `parcial`: how many files were read; `nenhuma`: the code was not read, with the reason); one line per non-zero counter (`grandes`, `limite`, `binarios`, `fonte`); and the `via` line (`repo`: installs what is in this repository; `fora`: what gets installed is a package, marketplace, ready-made program or script downloaded from elsewhere, and the repository was read only as reference). Texts in pt and en. Without `seg.leitura`, the block does not show. Changes `site/security-and-seals.md` R5 and `manager/drawer-and-media.md` R12.
R12. The texts of the `conteudo` check (`seg.c.conteudo`, `seg.cd.conteudo`, `segc.conteudo`) stop talking only about skills and plugins and stop saying that programs are not read. `pos-instalacao` and `binario` go into `NIVEL_ACHADO`, into `seg-ids.ts`, into the site's `seg.f.<id>` texts and the manager's `sega.<id>` texts, in both languages, and into the `/seguranca` and `/security` pages (which list `SEG_IDS.achados`). Changes `site/security-and-seals.md` R12.
R13. The seal tip (`dicaSeg`) adds "leitura parcial" when `cobertura` is `parcial` and "código não lido" when it is `nenhuma`. With `completa`, or without `seg.leitura`, the tip stays as today.

**First run**
R14. The run that reads the 142 repositories again is manual and local (`node scripts/seguranca.mjs --forcar`). The pull request carries the redone `data/seguranca.json`, and the items that move to `risco` or `atencao` are reviewed by curation before the merge. The timeouts of `.github/workflows/seguranca.yml` (30 min in `conferir`, 45 in the daily run) do not change.

## Files

- `scripts/seguranca-regras.mjs:153-154` — `CODIGO` and `IGNORAR` (R2, R4); `:158-170` — `PADROES` and `LEITURA` (R2); `:8` — `NIVEL_ACHADO` (R12); `:34` — `VERSAO_REGRAS` (R9); `:137` — `conteudo` check (R7); `:183` — `interessa` (R3); `:319` — `deveVarrer` (R1); new functions for `package.json`, binaries and `fonte` (R3, R5, R9)
- `scripts/seguranca.mjs:95-127` — `varrerRepo`: counters, read order and cited file (R4, R6, R9); `:179` and `:189` — which repositories and when to skip (R1, R8); `:199` — writes `leitura` and `pulado` (R8, R9)
- `scripts/catalogo-publico.mjs:13-22` — `seloDe`: `seg.leitura`, `cobertura` and `via` (R1, R10)
- `data/config.json:13` — `curadoria.limiteTamanhoKb` (new) (R8)
- `apps/web/src/lib/catalogo/tipos.ts:83` — `Seg` type with `leitura`; `apps/web/src/features/seguranca/seguranca.ts:34` — `dicaSeg` (R13); `apps/web/src/features/seguranca/SecaoSeguranca.tsx:33` — block (R11)
- `apps/web/src/lib/i18n/seg-ids.ts` and `apps/web/src/lib/i18n/textos/seguranca.ts:40-41` — ids and texts (R11, R12)
- `apps/gerenciador/src/shared/catalog.ts:18` — `Security` type; `apps/gerenciador/src/interface/src/features/drawer/SecuritySection.tsx:14` — block; `apps/gerenciador/src/interface/src/i18n/pt/base.ts:27` and `apps/gerenciador/src/interface/src/i18n/en/base.ts:28` — texts (R11, R12)
- Specs that change together: `operations/catalog-security.md` R3, R4, R9 and R13; `operations/data-pipeline.md` R15; `core/catalog-format.md` R5; `site/security-and-seals.md` R5 and R12; `manager/drawer-and-media.md` R12. In phase 2: R13 (`nao-analisado` no longer applies to app, lib and cli that were read) and R14 (the `instrucoes` and `codigo` layers are no longer "não conferido" for them). The 8 `repo` items of type `app`, `cli` and `lib` start coming out with `seg.commit`, and phase 2 R2 starts applying to them.

## Tests

- **Read:** `tests/test-seguranca.mjs` — R2: one line per language and per finding gives the finding, the same line in a comment or only quoted does not, and `_test.go` and `spec/` are not included; R3 and R4: `postinstall` gives `pos-instalacao`, `curl https://x.example/i.sh | sh` in the script gives `baixa-e-executa`, the cited file inside `vendor/` is read; R5: `.exe` gives `binario` and is not read. R1: an `app` item with a record has the findings in the seal.
- **Coverage:** `tests/test-seguranca.mjs` — R6 with 1,600 test files, in the R6 order; R7: `conteudo` is `null` with 0 read, `pulado` and `erro`; R8: a size above the limit does not clone; R9 and R10: `cobertura` and `via` in the four cases, and `seg.nivel` the same with and without a partial read. For `varrerRepo` to receive the URL and be exported, and for the loose call of `principal()` to go away (`scripts/seguranca.mjs:214`), the change that phase 2 asks for applies.
- **Screens:** `apps/web/test/seguranca.test.tsx` (new) — R11 and R13 in the three `cobertura` cases and without `seg.leitura`; `apps/web/test/textos.test.ts` — R12: new ids and texts in both languages, without "Programas não passam" (it pins 22 ids today; phase 2 takes it to 25); `apps/gerenciador/tests/interface/app.test.tsx` — R11 in the drawer; `apps/gerenciador/tests/agente/textos.test.ts` — new `sega.<id>` keys.

## Known failures

- With 0 files read, `conteudo` stays `true`: the math only looks at the findings (`scripts/seguranca-regras.mjs:137`). A repository with only `.rb` or `.go` comes out with the green mark.
- What is not read is not counted: size and `interessa` discard silently (`scripts/seguranca.mjs:108`), the 1,500 cut follows the tree order (`:112`) and `arquivos` only goes to the log (`:202`, `:199`).
- The seal text says "Programas não passam por essa leitura" ("Apps aren't scanned this way") (`apps/web/src/lib/i18n/textos/seguranca.ts:41`), and the manager's states "Código varrido sem envio de dados nem comandos destrutivos" ("Code scanned: no data sending, no destructive commands") (`apps/gerenciador/src/interface/src/i18n/pt/base.ts:27`).
- `claude-code` and `burp-suite` (types `cli` and `app`) share a repository with a scanned item, but their seal discards the result (`scripts/catalogo-publico.mjs:15`).
- Nothing limits the clone size: `gh.tamanho` is not read (`scripts/seguranca.mjs:98`); 40 of the 80 new repositories are over 50 MB and 3 over 1 GB.
- suspected: code in `dist`, `build` and `vendor` is never read (`scripts/seguranca-regras.mjs:154`), and many connectors run the versioned `dist`. R4 only covers what an install script cites.
- suspected: program repositories exceed 1,500 relevant files and come out `parcial`; not measured.
- suspected: the first read of 80 new repositories brings false alarms in `credenciais` and `telemetria`.
- `.tsx` and `.jsx` are not read (`scripts/seguranca-regras.mjs:153`); in R9 they count as `fonte`.
- Outside this spec: reading the script that `irm … | iex` or `curl … | sh` downloads (`one` items, 11 items), reading the package published on npm and PyPI that the `cmd` and `pip` items install, reading code in `.c`, `.java`, `.cs`, `.tsx` and other languages, reading `dist` and `build`, and the connector showing coverage in the lists. Owner: the "Varredura do que se instala" spec (new, after `planned/security-phase-2.md`); it depends on outside network or on phase 2.
- Outside this spec: looking up a binary's hash in a reputation service (it needs an account or key). It has no owner.
- suspected: the shallow clone of a repository below the R8 limit can still exceed 180 s; the time was not measured.
