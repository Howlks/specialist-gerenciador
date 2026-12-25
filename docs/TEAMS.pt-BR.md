# Specialist Agent para equipes

*In English: [TEAMS.md](TEAMS.md) (a versão de referência).*

Duas coisas para uma equipe, as duas grátis e sem nenhum servidor nosso: um **catálogo privado**, com as skills, os plugins e os conectores de vocês ao lado dos públicos, e uma **política**, que diz o que pode ser instalado. As duas funcionam no terminal, no conector MCP e na janela do gerenciador, que segue a política do computador e não conhece a da pasta de um projeto.

## Catálogo privado

Crie um repositório Git (privado ou não) com um `catalog.json` na raiz:

```
team-catalog/
  catalog.json      os itens e packs (o único arquivo que o Specialist Agent lê)
  README.md         para as pessoas da equipe
```

<!-- example: catalog -->
```json
{
  "version": 1,
  "items": [
    {
      "id": "acme-review",
      "name": "Acme code review",
      "repo": "acme/review-skill",
      "kind": "skill",
      "env": ["ccpc"],
      "sub": "Reviews a change with the rules of our team",
      "what": "Reads the change and points out what does not follow our guide.",
      "i": { "t": "skilldir", "url": "https://github.com/acme/review-skill", "dir": "acme-review" }
    },
    {
      "id": "acme-tickets",
      "name": "Acme tickets",
      "repo": "acme/tickets-mcp",
      "kind": "mcp",
      "env": ["ccpc"],
      "sub": "Lets the AI read our tickets",
      "i": { "t": "cmd", "c": ["claude mcp add --scope user acme-tickets -- npx -y @acme/tickets-mcp@1.2.0"] }
    }
  ],
  "packs": [
    { "id": "acme-start", "name": "Acme: first day", "goal": "What everyone here uses", "mods": ["acme-review", "acme-tickets", "context7"] }
  ]
}
```

Um pack pode misturar os itens de vocês com os públicos (o `context7` acima). Depois, em cada computador:

```
specialist-agent private add https://github.com/acme/team-catalog
specialist-agent install combo:acme-start
specialist-agent private update
specialist-agent private remove
```

- **O acesso é o do seu próprio Git.** Nenhuma senha ou token é lido ou guardado. No GitHub, rode `gh auth login` e depois `gh auth setup-git` uma vez.
- **Os itens ficam no seu computador.** Eles nunca entram em códigos, links, relatórios nem na cópia do Drive. O conector MCP também não os mostra à IA, a não ser que você adicione o catálogo com `--connector`.
- **Eles nunca se passam por um item público.** Saem marcados como privados, sem selo de análise, e não podem usar o id, o nome nem o repositório de um público.
- **Ninguém do Specialist Agent lê esses itens.** Instalar um deles roda o que o repositório de vocês diz. O plano sempre mostra os comandos antes e pergunta.
- Se algo no arquivo estiver errado, o catálogo privado inteiro fica de fora, o motivo aparece e o público continua funcionando.

`kind` é `skill`, `plugin`, `mod`, `mcp`, `app`, `lib` ou `cli`. `env` é onde funciona: `chat`, `ccweb`, `ccpc` (Claude Code no computador) ou `app`. `i` diz como instalar: `skilldir` clona o repositório de uma skill na pasta de skills, e `cmd` roda comandos em ordem.

## Política

Ponha um `specialist-policy.json` na raiz do repositório do projeto. Para um computador inteiro, use `~/.specialist-agent/policy.json`. Com os dois, valem os dois.

<!-- example: policy -->
```json
{
  "version": 1,
  "allowed": { "items": ["acme-review", "acme-tickets", "context7"], "owners": ["anthropics"] },
  "forbidden": { "items": [], "owners": ["some-owner"] },
  "required": ["acme-review"]
}
```

- `allowed` (permitidos): quando existe, só esses itens e donos instalam. Deixe de fora para não restringir nada.
- `forbidden` (proibidos): sempre ganha de `allowed`.
- `required` (obrigatórios): o que todos precisam ter. Nada instala sozinho: a conferência diz o que falta.
- `owners` são donos no GitHub. Um item listado com um dono e instalado de outro precisa dos dois. Um item do catálogo privado precisa do id.

Com um item recusado, o pedido inteiro para e nada é instalado. Os perfis e a biblioteca também seguem a política: não ligam um item proibido nem guardam um obrigatório, e o `remove` não tira um obrigatório. O `rules install` e o `rules remove` também a seguem, pelo nome da regra. A mensagem diz qual arquivo decidiu. Um conector também é reconhecido pelo que ele executa: um proibido não volta com outro nome, por outro executor ou em outra versão. A política orienta a equipe, não é um muro: uma cópia local do programa ou um script que o abre ainda passam. Um arquivo de política com erro também para toda instalação até ser corrigido. O `specialist-agent analyze https://github.com/<dono>/<repositório>` também diz quando a política recusa aquele repositório, antes de você tentar instalar.

### Conferência e auditoria

| Comando | O que faz |
|---|---|
| `specialist-agent policy` | compara este computador com a política: falta, desligado, proibido instalado |
| `specialist-agent policy --json` | o mesmo, como arquivo de auditoria |
| `specialist-agent project --check` | confere o `specialist.json` do projeto com a política, sem ler o computador |
| `specialist-agent project --check --json` | o mesmo, para o CI |

Eles só leem, e saem com 1 quando algo não segue a política. No GitHub Actions:

```yaml
- run: npx -y specialist-agent project --check --json > policy-audit.json
```

Um projeto que lista itens privados no `specialist.json` precisa de `private add <url> --yes` antes da conferência, com acesso do Git a esse repositório.

A política é uma regra da equipe, não uma trava: quem pode editar o arquivo pode mudá-la. Proteja-o com as regras de revisão do repositório de vocês.
