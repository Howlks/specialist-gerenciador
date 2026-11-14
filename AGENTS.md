# Specialist Agent

Gerenciador de pacotes de IA: catálogo, gerenciador local, terminal e controlador de contexto. O mapa do código está em `docs/ARQUITETURA.md`.

## Antes de mexer

- Leia a spec da feature em `docs/specs/` (o índice é `docs/specs/README.md`). Só a dela.
- Mudou o comportamento, mude a spec no mesmo commit. Feature nova começa pela spec, em `docs/specs/planejado/`.

## Regras

- Trabalhe a partir da `v3`. A `main` é a versão 2, que acabou.
- Node 22.22 ou mais novo. `npm test` e `npm run typecheck` têm de passar antes do commit.
- Commits em inglês, no formato conventional commits, sem citar IA. Uma branch por trabalho, com PR; nunca push forçado.
- Dependência com versão exata, publicada há pelo menos 7 dias. Action fixada pelo commit.
- Regra de negócio fica em `packages/core`, uma vez só. Site, gerenciador e terminal usam a mesma.
- Todo texto de tela em português e inglês.
- Nada muda na máquina da pessoa sem ela confirmar. Arquivo de configuração de outra ferramenta nunca é regravado se não deu para ler.
- O selo de segurança diz "analisado", nunca "seguro".
- Não entra neste repositório: preço, custo, receita e decisão de negócio; segredo de qualquer tipo.
