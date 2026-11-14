# Segurança do catálogo

> Estado: parcial · Área: operação

## O que faz

Dá um selo a cada item (`ok`, `atencao`, `risco`) a partir de 8 checagens no build, de uma leitura diária do código e das instruções, e da conferência dos pacotes que o item roda por `npx` ou `uvx`. Item em `risco` só instala com o aviso de uso avançado aceito e sai dos packs comuns. O selo diz "analisado", nunca "seguro": leitura por padrões não pega ataque bem escrito.

## Regras

R1. O selo é o pior achado: algum `risco` dá `risco`; algum `atencao` dá `atencao`; senão `ok`. Achado `info` não muda o selo.
R2. A revisão manual em `data/seguranca-revisao.json` (`{ itemId: { nivel, nota, notaEn } }`) vale por cima do robô, no selo e na trava da R14.
R3. As 8 checagens (`true`, `false` ou `null` = não conferido): `origem`, `licenca`, `manutencao` (push há menos de 365 dias), `popular` (500 estrelas), `comunidade` (3 contribuidores), `oficial`, `comandos` (sem `curl|sh` de domínio alheio, `sudo` ou apagar `~`, `/`, `C:\`) e `conteudo` (varredura sem achado acima de `info`).
R4. A varredura lê os tipos `plugin`, `mod`, `skill` e `mcp`: clone raso do HEAD, arquivos até 300 KB, no máximo 1.500 arquivos e 12 achados por repositório, os mais graves primeiro.
R5. Repositório com o mesmo commit e a mesma `VERSAO_REGRAS` é pulado. Mudar uma regra sobe `VERSAO_REGRAS` e refaz tudo. `--forcar` varre tudo; `--so a,b` só esses ids.
R6. Sem conseguir baixar, o resultado anterior fica. Um erro de rede não apaga um alerta.
R7. Instruções (`SKILL.md`, `CLAUDE.md`, `AGENTS.md`, `.md` em `agents/`, `commands/`, `skills/`, `.claude/`):

- `injecao` (atenção): frases fixas que mandam ignorar as instruções.
- `texto-oculto`: inversão de direção ou tags Unicode (risco); três ou mais caracteres de largura zero seguidos (atenção). Bandeira de região não conta.
- `instrucao-escondida` (atenção): comentário HTML com ordem para o modelo (esconder algo do usuário, baixar, decodificar).
- `credenciais` (atenção): manda ler chave ou senha. Frase que proíbe não conta.
- `comando-ao-carregar`: `` !`cmd` `` roda ao carregar a skill (info); com rede, chave ou `rm` (atenção).

R8. Instruções e configuração (`hooks/hooks.json`, `.claude-plugin/plugin.json`, `.mcp.json`): `baixa-e-executa`, só com endereço de verdade na linha. Instalador conhecido ou do site do próprio projeto é `info`; de outro site, atenção.
R9. Código (`.sh .ps1 .py .js .ts` e parentes) e configuração: `credenciais`, `envia-dados` (risco), `apaga-arquivos` (risco), `ofuscado` (risco), `telemetria` (info). Comentário, leitura sem envio e frase entre aspas contam como defesa.
R10. Pacotes: os de `npx`, `bunx`, `pnpm dlx` e `uvx` nos comandos do catálogo e nos `.mcp.json` varridos. Vale para todo tipo de item. Endereço git e caminho local ficam de fora.
R11. Cada pacote é conferido a cada rodada, mesmo sem commit novo, no registro (npm, PyPI) e no OSV, na versão fixada ou na última:

- `pacote-inexistente` (risco): o nome não existe no registro.
- `pacote-malicioso` (risco): aviso `MAL-` no OSV.
- `pacote-vulneravel` (atenção): outra falha conhecida; guarda até 5 ids.
- `pacote-recente`: pacote criado há menos de 30 dias (atenção); versão de menos de 7 dias (info).

R12. Registro ou OSV sem resposta não marca nada. `SA_NO_NET=1` pula os pacotes.
R13. Resultado em `data/seguranca.json`, por repositório: `verificadoEm`, `commit` (12 hex), `regras`, `achados` e `pacotes`. O catálogo público sai sem `trecho` e sem `linha`.
R14. No build, item com selo efetivo `risco` ganha `avancado: 1` e o aviso padrão, e sai dos packs que não são de uso avançado. Site, gerenciador e terminal já pedem o aceite para item avançado.
R15. `--falhar-em-risco` não grava: monta o selo e sai com erro se houver item em risco. É o que roda no pull request.

## Arquivos

- `scripts/seguranca-regras.mjs` — `checarInstalacao`, `montarSeg`, `varrerArquivo`, `pacotesDe`, `achadosDePacote`
- `scripts/seguranca.mjs` — `varrerRepo`, `consultarPacote`, `conferirPacotes`, `conferir`
- `scripts/catalogo-publico.mjs` — `seloDe`, `travarRisco`, `nivelEfetivo`
- `.github/workflows/seguranca.yml` — diário (grava) e pull request (recusa risco)
- `apps/web/src/lib/i18n/textos/seguranca.ts`, `apps/gerenciador/src/interface/src/i18n/*/base.ts` — texto de cada achado

## Testes

- `tests/test-seguranca.mjs` — regras de instalação, instruções, baixar e rodar, pacotes, trava de risco, selo
- `apps/web/test/textos.test.ts` — todo achado tem texto nos dois idiomas

## Falhas conhecidas

- O `commit` varrido não é o instalado: a instalação pega o HEAD do dia. Veja `planejado/seguranca-fase-2.md`.
- O agente não confere a marca "li os avisos": quem chama `install` com a chave da janela instala item avançado (`apps/gerenciador/src/agente/rpc.ts:125`).
- Não verificado: injeção de prompt em linguagem natural, o que o script de um hook faz além dos padrões, typosquatting, segredos, mudança de dono, assinatura e proveniência dos pacotes, OpenSSF Scorecard.
- Não lidos: código de `app`, `lib` e `cli`; arquivos acima de 300 KB; binários; `.rb`, `.go`, `.rs`, `.php`; `postinstall`.
- Só a primeira ocorrência de cada padrão por arquivo é registrada.
