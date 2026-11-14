# Código de setup e compartilhar

> Estado: pronto · Área: site

## O que faz
Transforma uma lista de itens num código curto (`SA-...`) para mandar a outra pessoa.
O código entra por link ou colado na página de packs. A regra é a do pacote core.

## Regras
R1. Formato: `SA-` mais o base64url dos ids separados por vírgula. O prefixo vem de `marca.prefixoCodigo`.
R2. Também são lidos os prefixos antigos `PLUG-` e `PAC-`, em qualquer caixa.
R3. Cada id precisa casar com `^[a-z0-9][a-z0-9._-]{0,63}$`. Um id fora do formato invalida o código inteiro.
R4. O site fica só com os ids que existem no catálogo. Código sem nenhum id válido não faz nada.
R5. "Compartilhar" no Meu setup monta `<origem>/?setup=<código>` e copia na hora em que a caixa abre.
R6. O código compartilhado leva só o que a pessoa plugou, sem as dependências resolvidas.
R7. `?setup=<código>` em qualquer página: soma os itens ao setup, mostra o aviso e tira o parâmetro da URL.
R8. "Recebeu um código?" na página de packs: soma os itens ao setup. Código inválido mostra aviso.
R9. Itens que já estavam no setup não repetem. Se nada for novo, o aviso diz que já estava tudo lá.
R10. Se o navegador não deixa copiar, o campo é selecionado para a pessoa copiar à mão.

## Arquivos
- `packages/core/src/codes.ts:6` — formato do código
- `packages/core/src/codes.ts:30` — `decodeCode`
- `apps/web/src/lib/codigos.ts:9` — filtro pelo catálogo
- `apps/web/src/features/setup/Compartilhar.tsx:10` — link de compartilhar
- `apps/web/src/features/layout/EfeitosDeUrl.tsx:41` — `?setup=`
- `apps/web/src/features/packs/ImportarCodigo.tsx:16` — colar o código

## Testes
- `apps/web/test/logica.test.ts` — ida e volta com o prefixo do config e os prefixos antigos
- `apps/web/test/dados.test.ts` — id do catálogo não pode começar como um código
- Sem teste da caixa de compartilhar nem do campo de colar.

## Falhas conhecidas
- Nenhuma conhecida.
