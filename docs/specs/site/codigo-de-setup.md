# Código de setup e compartilhar

> Estado: pronto · Área: site

## O que faz

Transforma o setup da pessoa num código curto (`SA-...`) e num link para mandar a outra pessoa.
O código entra por link (`?setup=`) ou colado na página de packs.
O formato e a leitura do código são do pacote core: veja `docs/specs/nucleo/codigos-de-setup.md`. Esta spec trata só do uso no site.

## Regras

R1. O site gera o código com o prefixo de `marca.prefixoCodigo` mais `-` e o base64url dos ids separados por vírgula. Sem valor no config, o prefixo é `SA`. Hoje o config traz `SA`.
R2. A leitura aceita os prefixos `SA-`, `PLUG-` e `PAC-`, fixos no core, em qualquer caixa.
R3. Cada id precisa casar com `^[a-z0-9][a-z0-9._-]{0,63}$`, depois de tirar os espaços das pontas. Um id fora do formato invalida o código inteiro.
R4. O site fica só com os ids que existem no catálogo, na ordem e sem repetir.
R5. "Compartilhar" abre uma caixa com `<origem>/?setup=<código>` e copia o link na hora em que a caixa abre.
R6. O código leva só o que a pessoa plugou, sem as dependências resolvidas.
R7. `?setup=<código>` vale só nas páginas do grupo `(site)`. As páginas legais (`(legal-pt)` e `(legal-en)`) ignoram o parâmetro.
R8. "Recebeu um código?" na página de packs soma os itens ao setup. Código sem nenhum id válido mostra `import.bad`.
R9. Itens que já estavam no setup não repetem. Se nada for novo, o aviso é `toast.already`.
R10. Se o navegador não deixa copiar, o campo é selecionado para a pessoa copiar à mão.
R11. Com a caixa aberta, cada mudança no setup gera um novo link e copia de novo.
R12. Depois de copiar, sai um aviso: `copy.ok` quando copiou, `copy.sel` quando só selecionou o campo, `copy.fail` quando falhou.
R13. "Limpar" fecha a caixa de compartilhar.
R14. O `?setup=` é lido uma vez por carga da página, depois de o idioma estar pronto.
R15. Com pelo menos um id válido, os itens entram no setup com o rótulo `toast.setupLink`. Sem nenhum id válido, nada entra e não há aviso.
R16. Válido ou não, o parâmetro `setup` sai da URL com `history.replaceState`.
R17. Colar um código válido limpa o campo. Um código inválido fica no campo.

## Arquivos

- `apps/web/src/lib/codigos.ts:6-9` — `codigoDoSetup` (prefixo do config) e `idsDoCodigo` (filtro pelo catálogo)
- `apps/web/src/lib/config.ts:52` — `marca.prefixoCodigo`, padrão `SA`
- `packages/core/src/codes.ts:6` — prefixos aceitos na leitura e `decodeCode`
- `apps/web/src/features/setup/MeuSetup.tsx:88` — caixa de compartilhar e "Limpar"
- `apps/web/src/features/setup/Compartilhar.tsx:10` — link e cópia
- `apps/web/src/lib/scripts-externos.ts:70` — `copiar`
- `apps/web/src/features/layout/EfeitosDeUrl.tsx:41` — `?setup=`
- `apps/web/src/features/layout/Moldura.tsx:37` — onde `EfeitosDeUrl` é montado
- `apps/web/src/features/packs/ImportarCodigo.tsx:16` — colar o código
- `apps/web/src/features/setup/useSetup.ts:26` — `adicionar` e os avisos

## Testes

- `apps/web/test/logica.test.ts` — ida e volta com `SA` passado fixo (não lê o config), prefixo antigo `PLUG-` e id fora do catálogo
- `apps/web/test/dados.test.ts` — id do catálogo não pode começar como um código
- Sem teste da caixa de compartilhar, do `?setup=` nem do campo de colar.

## Falhas conhecidas

- Prefixo do config não lido: o site gera com `marca.prefixoCodigo` (`apps/web/src/features/setup/MeuSetup.tsx:88`, `apps/web/src/features/comunidade/BotaoEnviar.tsx:24`, `apps/web/src/features/app/links.ts:8`), mas a leitura só aceita `SA`, `PLUG` e `PAC` (`packages/core/src/codes.ts:6`). Outro prefixo no config gera códigos que o próprio site não lê.
- Prefixo misturado: `apps/web/src/features/app/protocolo.ts:12` e `apps/gerenciador/src/agente/versoes.ts:118` chamam `encodeSetup` sem o prefixo do config e geram sempre `SA-`.
- Falta spec dos outros geradores de código no site: enviar pack para a comunidade (`apps/web/src/features/comunidade/BotaoEnviar.tsx:24`) e `?codigo=` para o gerenciador acima de 30 ids (`apps/web/src/features/app/CartaoApp.tsx:20`).
