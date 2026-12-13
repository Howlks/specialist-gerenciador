# Security scan of every item

> Status: planned · Area: operations, site and manager

## What it does

The daily code read starts covering every catalog item, not only `plugin`, `mod`, `skill` and `mcp`. The seal shows what was read and what was left out: large files, binaries, code in other languages, the cut by limit and what the item really installs. It changes nothing on the user's computer. Phase 1 is in `operations/catalog-security.md`. Installing the analyzed commit and warning those who already have the item are in `planned/security-phase-2.md`. It is built in two PRs: PR1 in operations (R1 to R10 and R14), PR2 in the screens (R11 to R13), after PR1 produces `security.reading`. PR1 is built: R1 to R10 are now `operations/catalog-security.md` R3, R4, R9, R13 and R22 to R26, with the change summary of a released commit (R27) and the R12 finding ids and texts; the R14 run (`--forcar`, rules 4) is in its `data/security.json`, with the curation reviews it needed.

## Rules

**What is read**
R1. Every item has its repository (`item.repo`) scanned, of any type, including `app`, `lib` and `cli`: today 62 of the 142 repositories, with 80 missing (82 items). `shouldScan` (`scripts/security-rules.mjs:1014`) applies to all and the seal uses the scan result, not only the package findings (`scripts/public-catalog.mjs:16-18`). Changes `operations/catalog-security.md` R4 and R13 and `operations/data-pipeline.md` R15.
R2. `.rb`, `.go`, `.rs` and `.php` go into `CODE` and go through the code patterns of `operations/catalog-security.md` R9, with what each language uses. `_test.go` and `spec/` stay out, like `test/`.

- `credenciais` (only on the line that reads the file): Go `os.ReadFile`, `ioutil.ReadFile`, `os.Open`; Ruby `File.read`, `File.open`, `IO.read`; Rust `fs::read`, `fs::read_to_string`, `File::open`; PHP `file_get_contents`, `fopen`, `readfile`.
- `envia-dados` (network call and secret on the same line, as today): Go `http.Post`, `http.NewRequest`; Ruby `Net::HTTP`, `Faraday`; Rust `reqwest::`, `ureq::`; PHP `curl_exec`, `curl_setopt`. Secret: the whole environment (Go `os.Environ()`, Ruby `ENV.to_h`, Rust `env::vars()`, PHP `getenv()`) or a path from `CREDENTIALS`.
- `ofuscado`: Ruby `eval(Base64.decode64(`; PHP `eval(base64_decode(` and `eval(gzinflate(`. Go and Rust have no pattern.
- `apaga-arquivos`: Go `os.RemoveAll`, Ruby `FileUtils.rm_rf`, Rust `fs::remove_dir_all`, with `/`, `~` or the home folder (`os.Getenv("HOME")`, `Dir.home`, `dirs::home_dir()`). PHP has no pattern.

R3. `package.json` goes into the read. With `preinstall`, `install`, `postinstall` or `prepare` in `scripts`, the repository gets `pos-instalacao` (info, `file` is the `package.json`, once per repository). The text of each of these scripts goes through the code patterns and through `baixa-e-executa`, with the levels from there (`operations/catalog-security.md` R8 and R9).
R4. A file that one of these scripts cites (`node x.js`, `sh x.sh`, `python x.py`, `pwsh x.ps1`) goes into the read even inside an ignored folder (`vendor`, `dist`, `build`, `test`…).
R5. A binary is not read. A file with the extension `.exe .dll .so .dylib .msi .dmg .pkg .deb .rpm .apk .jar .wasm .node` gives the repository the finding `binario` (info, `file` is the first by path, once per repository). There is no query to an outside service, and no hash is sent: the binary is only declared as not read.
R6. Past 1,500 relevant files, `package.json`, configuration and the files an install script runs (R4) go first, then instructions, then shell scripts (`.sh .bash .zsh .ps1 .psm1 .bat .cmd`), and only then the rest, by path. The cut stops following the `git ls-tree` order.
R7. The `conteudo` check is `null` when no file was read, when the repository was skipped (R8) or had a clone error. With a file read, it is `true` or `false` by the repository's findings, as today, also when `source` is `fora` (R10): the R11 block warns that the code read is not the code installed. Changes `operations/catalog-security.md` R3.

**Large repository**
R8. A repository with `gh.size` (KB, `data/stats.json`) above `config.curadoria.limiteTamanhoKb` is not cloned: it writes `{ regras, skipped: "tamanho", skippedAt }`, without `erro`, keeping the previous `checkedAt` (nothing was read), and looks again on every run. `data/config.json` gets `limiteTamanhoKb: 1000000`; without the key, there is no limit. The clone stays shallow and with today's timeout (180 s).

**What is recorded**
R9. `data/security.json` keeps, per repository, `reading: { large, overLimit, binaries, otherSource }`, next to `files` (the count of files read, from phase 2 R1): `large`, the ones that would be read but are over 300 KB; `overLimit`, the ones left over beyond the 1,500; `binaries`, the ones of R5; `otherSource`, code files in a language that is not read (`.c .cc .cpp .h .hpp .cs .java .kt .swift .m .lua .dart .vue .svelte .tsx .jsx`, list in the code). `RULES_VERSION` goes up to 4 (phase 2 R1 comes first and already took it to 3) and the next run reads everything again. `read` is not written here: it is the `files` of phase 2 R1, which stays where it is.
R10. The build takes `security.reading` to the public catalog, with the R9 object plus `read` (the `security.files`), `coverage` and `source`. `coverage`: `completa` (`read` above 0 and the four not-read counters at 0), `parcial` (`read` above 0 and some counter above 0), `nenhuma` (`read` 0, `skipped`, clone error or repository with no record; carries `reason`: `tamanho` or `clone`, when there is one). `source`: `repo` if `i.t` is `repo` or `skilldir`; `fora` for the other methods (`cmd`, `pip`, `one`, `open`, `info`). None of this changes `security.level`, the `security` filter or `advanced`. Changes `core/catalog-format.md` R5.

**What the user sees**
R11. The Security section of the site drawer and of the manager gains the "O que foi lido" block, with: the `coverage` line (`completa`: read in full; `parcial`: how many files were read; `nenhuma`: the code was not read, with the reason); one line per non-zero counter (`large`, `overLimit`, `binaries`, `otherSource`); and the `source` line (`repo`: installs what is in this repository; `fora`: what gets installed is a package, marketplace, ready-made program or script downloaded from elsewhere, and the repository was read only as reference). Texts in pt and en. Without `security.reading`, the block does not show. Changes `site/security-and-seals.md` R5 and `manager/drawer-and-media.md` R12.
R12. The texts of the `conteudo` check (`security.c.conteudo`, `security.cd.conteudo`, `segc.conteudo`) stop talking only about skills and plugins and stop saying that programs are not read. `pos-instalacao` and `binario` go into `FINDING_LEVEL`, into `security-ids.ts`, into the site's `security.f.<id>` texts and the manager's `sega.<id>` texts, in both languages, and into the `/pt/security` and `/security` pages (which list `SECURITY_IDS.findings`). Changes `site/security-and-seals.md` R12.
R13. The seal tip (`securityTip`) adds "leitura parcial" when `coverage` is `parcial` and "código não lido" when it is `nenhuma`. With `completa`, or without `security.reading`, the tip stays as today.

**First run**
R14. The run that reads the 142 repositories again is manual and local (`node scripts/security.mjs --forcar`). The pull request carries the redone `data/security.json`, and the items that move to `risco` or `atencao` are reviewed by curation before the merge. The timeouts of `.github/workflows/seguranca.yml` (30 min in `conferir`, 45 in the daily run) do not change.

## Files

- Built in PR1: `scripts/security-rules.mjs`, `scripts/security.mjs`, `scripts/public-catalog.mjs` and `data/config.json` (see `operations/catalog-security.md` Files); `apps/web/src/lib/i18n/security-ids.ts`, `apps/web/src/lib/i18n/texts/security.ts` and `apps/manager/src/interface/src/i18n/*/base.ts` got the `pos-instalacao` and `binario` texts and the site's new `conteudo` text (R12)
- `apps/web/src/lib/catalog/types.ts:94` — `Security` type with `reading`; `apps/web/src/features/security/security.ts:47` — `securityTip` (R13); `apps/web/src/features/security/SecuritySection.tsx:15` — block (R11)
- `apps/manager/src/shared/catalog.ts:18` — `Security` type; `apps/manager/src/interface/src/features/drawer/SecuritySection.tsx:14` — block; `apps/manager/src/interface/src/i18n/pt/base.ts:35` and `apps/manager/src/interface/src/i18n/en/base.ts:36` — `segc.conteudo` text (R11, R12)
- Specs that change together: `operations/catalog-security.md` R3, R4, R9, R13 and R22 to R27, `operations/data-pipeline.md` R15 and `core/catalog-format.md` R5 (done in PR1); `site/security-and-seals.md` R5 and R12; `manager/drawer-and-media.md` R12. In phase 2: R13 (`nao-analisado` no longer applies to app, lib and cli that were read) and R14 (the `instrucoes` and `codigo` layers are no longer "não conferido" for them). The 8 `repo` items of type `app`, `cli` and `lib` start coming out with `security.commit`, and phase 2 R2 starts applying to them.

## Tests

- **Read (PR1, built):** `tests/test-security.mjs` — R2: one line per language and per finding gives the finding, the same line in a comment or only quoted does not, and `_test.go` and `spec/` are not included; R3 and R4: `postinstall` gives `pos-instalacao`, `curl https://x.example/i.sh | sh` in the script gives `baixa-e-executa`, the cited file inside `vendor/` is read; R5: `.exe` gives `binario` and is not read. R1: an `app` item with a record has the findings in the seal.
- **Coverage (PR1, built):** `tests/test-security.mjs` — R6 with 1,600 paths in the R6 order, and the cut on a local repository; R7: `conteudo` is `null` with 0 read, `skipped` and `erro`; R8: a size above the limit gives `skipped` and keeps the findings (the `main()` branch that skips the clone has no test); R9 and R10: `coverage` and `source` in the four cases, and `security.level` the same with and without a partial read. `scanRepo` is already exported with the `base` option, and importing `scripts/security.mjs` runs nothing (`operations/catalog-security.md` R21).
- **Screens:** `apps/web/test/security.test.tsx` (new) — R11 and R13 in the three `coverage` cases and without `security.reading`; `apps/web/test/texts.test.ts` — R12: new ids and texts in both languages, without "Programas não passam" (PR1 took it to 24 ids and checks the new `conteudo` text; phase 2 takes it to 27); `apps/manager/tests/interface/app.test.tsx` — R11 in the drawer; `apps/manager/tests/agent/texts.test.ts` — new `sega.<id>` keys.

## Known failures

- The screens do not show `security.reading` yet (R11, R13), and the manager's `segc.conteudo` still reads "Código varrido sem envio de dados nem comandos destrutivos" ("Code scanned: no data sending, no destructive commands") (`apps/manager/src/interface/src/i18n/pt/base.ts:27`), even when the seal says nothing was read.
- suspected: code in `dist`, `build` and `vendor` is read only when an install script runs it (R4), and many connectors run the versioned `dist`.
- Program repositories come out `parcial`: in the R14 run, 87 of 144 items (code in other languages in 75, files over 300 KB in 31, binaries in 21, the 1,500 cut in 10).
- The R14 run brought two false alarms, reviewed by curation in `data/security-review.json`: `ofuscado` in `clawd-on-desk` and `credenciais` in a deny list of `anthropics/claude-plugins-official` (`frontend-design`).
- `.tsx` and `.jsx` are not read; in R9 they count as `otherSource`.
- Outside this spec: reading the script that `irm … | iex` or `curl … | sh` downloads (`one` items, 11 items), reading the package published on npm and PyPI that the `cmd` and `pip` items install, reading code in `.c`, `.java`, `.cs`, `.tsx` and other languages, reading `dist` and `build`, and the connector showing coverage in the lists. Owner: the "Varredura do que se instala" spec (new, after `planned/security-phase-2.md`); it depends on outside network or on phase 2.
- Outside this spec: looking up a binary's hash in a reputation service (it needs an account or key). It has no owner.
- suspected: the shallow clone of a repository below the R8 limit can still exceed 180 s; the time was not measured.
