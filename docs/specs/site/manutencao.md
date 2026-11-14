# Modo manutenção

> Estado: pronto · Área: site

## O que faz
Troca todas as páginas do site publicado por um aviso de manutenção.
Os arquivos que o gerenciador e os instaladores leem continuam no ar.
Hoje está ligado: `data/manutencao.json` tem `"ligada": true`.

## Regras
R1. Configuração em `data/manutencao.json`: `ligada` (booleano) e `texto` (a frase do aviso).
R2. O script roda no fim de `npm run build`.
R3. Só age quando `ligada` é `true` e uma destas vale: o build roda numa GitHub Action que não seja "Validar", ou a variável `MANUTENCAO=1` está definida.
R4. Troca todo arquivo `.html` de `apps/web/out`, em qualquer pasta, pela mesma página de aviso.
R5. Não toca em `app.json`, `catalog.json`, `cursos.json`, `instalar.sh` nem `instalar.ps1`.
R6. A página de aviso tem `noindex`, tema claro e escuro, o texto do config e o e-mail de contato.
R7. O texto do config é escapado antes de entrar no HTML. Sem texto, vale "O site volta em breve."
R8. Sem `apps/web/out`, o script para com erro.
R9. Para publicar em manutenção pelo computador: `MANUTENCAO=1 npm run build && npm run publicar`.
R10. Para sair da manutenção: ponha `"ligada": false`, faça o commit e publique de novo.

## Arquivos
- `scripts/manutencao.mjs:16` — quando age
- `scripts/manutencao.mjs:63` — troca das páginas
- `data/manutencao.json` — configuração
- `package.json` — `build` chama o script no fim

## Testes
- Sem teste.

## Falhas conhecidas
- Com a manutenção ligada, a Action "Lançar versão" roda `npm test`, que faz o build já com as páginas trocadas. O teste do export espera o HTML real e falha. Conclusão por leitura; não foi rodado. `.github/workflows/lancar-versao.yml:71`, `apps/web/test/exportacao.test.ts:39`
- O e-mail de contato está fixo no script, sem ler o config. `scripts/manutencao.mjs:56`
- Com a manutenção ligada, o gerenciador continua lendo as prévias e o catálogo do site, mas os links dele para páginas do site caem no aviso.
