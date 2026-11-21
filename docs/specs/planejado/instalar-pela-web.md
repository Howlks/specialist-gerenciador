# Instalar pela web

> Estado: planejado · Área: site, operação e núcleo

## O que faz

Deixa a pessoa colocar skills, plugins e conectores na IA dela pelo site, sem instalar o gerenciador. Cada IA aceita um caminho diferente; o site mostra o melhor para a IA escolhida. O gerenciador local continua sendo o caminho completo (atualizar, desligar, voltar versão, medir contexto).

## Regras

**O repositório é um marketplace**

R1. O build gera `.claude-plugin/marketplace.json` com o plugin da casa e cada plugin do catálogo, fixado pelo `sha` analisado. Item em risco fica de fora.
R2. Um marketplace por tema (`marketplaces/<tema>.json`), para a pessoa adicionar só "vídeo" ou só "jogos".
R3. `claude plugin validate` roda no CI sobre os arquivos gerados.

**Um botão por IA**

R4. O botão "Instalar" pergunta a IA uma vez e lembra (`estado local`). Para cada uma:

| IA | Sem baixar nada | Como |
|---|---|---|
| Claude (chat e desktop) | sim | copiar `Howlks/specialist-agent` e abrir Personalizar > Plugins > Adicionar marketplace |
| Claude Code | um comando | `claude plugin install <item> --marketplace Howlks/specialist-agent` |
| Cursor | sim, para conector | link `cursor://anysphere.cursor-deeplink/mcp/install?...` |
| VS Code | sim, para conector | link `vscode:mcp/install?...` |
| Codex, Gemini e outros | um comando | o comando da própria ferramenta |
| ChatGPT e skill avulsa no Claude | baixa um arquivo | `.zip` da skill, gerado no CI |

R5. Todo botão mostra o comando ou o endereço inteiro antes, sem cortar, e o selo de segurança do item.
R6. Skill avulsa: o CI gera `/skills/<id>.zip` a partir do commit analisado. O nome do arquivo leva os 12 primeiros hex do commit.

**Conector hospedado (o caminho sem instalar skill nenhuma)**

R7. Um servidor MCP remoto da casa, que a pessoa adiciona uma vez como conector. Ferramentas só de leitura: `search_catalog`, `get_item`, `list_packs`, `achar_skills`, `carregar_skill`.
R8. `carregar_skill` entrega o `SKILL.md` e os arquivos da skill sob demanda, direto na conversa. Só conteúdo gerado no CI a partir do commit analisado; nunca busca nada na hora.
R9. Sem conta e sem guardar nada de quem usa. Hospedagem em plano grátis; se o limite diário estourar, responde com o link do site.
R10. Quando os clientes carregarem a extensão de skills do MCP (`skills/list`, `skills/get`), o servidor atende também por ela.
R11. O conector hospedado nunca tem ferramenta que muda a máquina. Isso é do conector local.

## Arquivos

- `scripts/dados.mjs` — gerar os marketplaces e os `.zip`
- `apps/web/src/features/app/` — botão por IA
- `packages/cli/src/mcp/tools.ts` — ferramentas que o servidor remoto reaproveita
- novo: `apps/conector/` — o servidor remoto

## Testes

- Marketplace gerado: todo plugin com `sha`, nenhum em risco, validado.
- Botão: um teste por IA, com o comando inteiro visível.
- Conector: as cinco ferramentas respondem igual ao conector local para o mesmo catálogo.

## Falhas conhecidas

- A confirmar antes de construir: se o plano grátis do Claude aceita adicionar marketplace; se `claude-cli://` aceita comando de instalar preenchido; quais clientes já carregam a extensão de skills do MCP; os comandos atuais do sucessor do Gemini CLI.
- Sessão do Claude Code na nuvem não instala plugin do repositório: ali o caminho é o conector hospedado ou a skill na conta.
