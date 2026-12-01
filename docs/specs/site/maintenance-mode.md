# Modo manutenção

> Estado: pronto · Área: site

## O que faz
Troca todas as páginas do site publicado por um aviso de manutenção.
Os arquivos que o gerenciador e os instaladores leem continuam no ar.
Hoje está ligado: `data/manutencao.json:2` tem `"ligada": true`.
A publicação que usa o modo está em `docs/specs/operations/site-publishing-and-maintenance.md` e em `docs/specs/operations/versioning-and-release.md`.

## Regras
R1. Configuração em `data/manutencao.json`: `ligada` e `texto` (a frase do aviso).
R2. O script roda no fim de `npm run build`.
R3. Só age quando `ligada` tem valor verdadeiro para o JavaScript e uma destas vale: o build roda numa GitHub Action cujo `GITHUB_WORKFLOW` não seja "Validar", ou a variável `MANUTENCAO=1` está definida.
R4. Troca todo arquivo `.html` de `apps/web/out`, em qualquer pasta, pela mesma página de aviso, `404.html` inclusive.
R5. Não toca em nenhum arquivo que não termine em `.html`: `app.json`, `catalog.json`, `cursos.json`, `instalar.sh`, `instalar.ps1`, os dados de navegação `*.txt`, `sitemap.xml` e `robots.txt` saem com o conteúdo real.
R6. A página de aviso tem `noindex`, tema claro e escuro, o título "Estamos preparando uma versão nova", o texto do config e o e-mail de contato.
R7. O texto do config é escapado antes de entrar no HTML. Sem texto, vale "O site volta em breve."
R8. Quando o modo age e falta `apps/web/out`, o script para com erro e código 1. Quando não age, sai com 0 sem conferir a pasta.
R9. Para publicar em manutenção pelo computador: `MANUTENCAO=1 npm run build && npm run publicar`.
R10. Para sair da manutenção: ponha `"ligada": false`, faça o commit e publique de novo.
R11. Sem `data/manutencao.json`, o config vira vazio e o script sai com 0 sem trocar nada e sem avisar.
R12. Ao terminar, o script imprime quantas páginas trocou.
R13. Chamada pela "Lançar versão", a "Publicar o site" roda com o nome de quem chama, que não é "Validar", e também publica em manutenção.

## Arquivos
- `scripts/manutencao.mjs:15` — leitura do config
- `scripts/manutencao.mjs:17` — quando age
- `scripts/manutencao.mjs:25` — página de aviso
- `scripts/manutencao.mjs:63` — troca das páginas
- `data/manutencao.json` — configuração
- `package.json:12` — `build` chama o script no fim
- `.github/workflows/lancar-versao.yml:177` — chama a "Publicar o site"

## Testes
- Sem teste.

## Falhas conhecidas
- Com a manutenção ligada, nenhuma versão sai. O job `testar` da "Lançar versão" roda `npm test` (`.github/workflows/lancar-versao.yml:70`), que faz o build com as páginas trocadas. O teste do export cobra `<!DOCTYPE html>` e `Specialist <b>Agent</b>` (`apps/web/test/exportacao.test.ts:41`, `:45`) e proíbe "em breve" fora da página Apoie (`:64`); o texto atual (`data/manutencao.json:3`) e o texto padrão (`scripts/manutencao.mjs:24`) têm "em breve". Conclusão por leitura; não foi rodado. A correção ainda não tem spec e vai num PR à parte: o `scripts/manutencao.mjs` age só com uma variável que o passo de build de `.github/workflows/publicar-site.yml` define. Muda R3 daqui e `operations/site-publishing-and-maintenance.md` R11.
- `ligada` não é conferido como booleano: `"false"` como texto, `1` ou `"sim"` também ligam o modo. `scripts/manutencao.mjs:17`
- A página de aviso só tem português, contra a regra de todo texto de tela em português e inglês. `scripts/manutencao.mjs:26`, `:31`, `:53-56`
- O e-mail de contato está fixo no script, sem ler o config. `scripts/manutencao.mjs:56`
- O `sitemap.xml` continua publicado e aponta para páginas que agora são aviso com `noindex`; os `*.txt` de navegação continuam com o conteúdo real das páginas. `scripts/manutencao.mjs:67`
- Com a manutenção ligada, o gerenciador continua lendo as prévias (`apps/gerenciador/src/interface/src/features/midia/Midia.tsx:31`) e o catálogo (`apps/gerenciador/src/agente/catalog.ts:45`) do site, mas os links dele para páginas do site caem no aviso (`apps/gerenciador/src/interface/src/features/drawer/SecuritySection.tsx:78`, `apps/gerenciador/src/interface/src/features/settings/SettingsScreen.tsx:128`, `apps/gerenciador/src/interface/src/features/updates/UpdateBanner.tsx:49`).
