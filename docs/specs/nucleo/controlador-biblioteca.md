# Controlador: biblioteca

> Estado: parcial · Área: núcleo

## O que faz

Tira um item do contexto da IA sem apagar: o item vai para `~/.specialist-agent/biblioteca`, com o caminho de volta anotado. `specialist-agent biblioteca guardar|devolver|roteador|listar` é a interface.

## Regras

R1. Só é gerenciável o que é do usuário. Nunca: item de projeto, arquivo de instruções, o roteador, o conector do Specialist Agent e pasta de outra IA.
R2. Quatro alavancas, conforme o item:

- `arquivo`: move a pasta ou o arquivo para `biblioteca/<ia>/<tipo>/<nome>`.
- `json`: tira `mcpServers.<nome>` do arquivo e grava o valor em `biblioteca/<ia>/mcp/<nome>.json`, com modo 600 no Mac e no Linux.
- `toml` (Codex): põe `enabled = false` na tabela e guarda o valor anterior.
- `flag` (plugin do Claude Code): põe `enabledPlugins[id] = false` em `settings.json` e guarda o valor anterior.

R3. Manifesto `biblioteca/manifesto.json`: `versao: 1`, `guardados[]`, `criados[]`, `perfis{ia: {ativo, antes[], em}}`, `ordens`. Para ler e mostrar, manifesto ilegível ou com outra versão vale como vazio. Para mudar, ele para a mudança com um erro que cita o caminho, e o arquivo fica igual.
R4. `guardar` anota no manifesto antes de mexer. Se a mudança falha, a anotação sai. A exceção é o item que já foi inteiro para a biblioteca quando só a origem não saiu (`ErroOrigemFicou` de R7): a anotação fica e o erro diz o que apagar à mão.
R5. `devolver` não sobrescreve: se o lugar foi ocupado, falha com aviso e o item continua na biblioteca. No `toml`, se o arquivo ou a tabela sumiu, o registro sai do manifesto sem aviso. Se o item voltou inteiro e só a cópia da biblioteca não saiu (`ErroOrigemFicou`), a anotação sai e o erro diz o que apagar à mão.
R6. Na volta de um conector JSON, as chaves do objeto voltam à ordem anotada na primeira saída; as que a pessoa criou depois vão para o fim. A ordem anotada sai quando nada daquele objeto continua guardado. O arquivo é regravado com o recuo da primeira linha recuada (sem ela, 2 espaços), com CRLF se já tinha e com a quebra final se já tinha. A cópia da biblioteca é apagada.
R7. Toda gravação usa o temporário `<arquivo>.<pid>.sa-tmp`, manda o texto para o disco (`fsync`) e troca de nome; no Mac e no Linux, o arquivo regravado mantém o modo que tinha. Se a gravação ou o `fsync` falha, o temporário sai, o arquivo de antes fica e o erro sobe. Antes de gravar, saem os temporários do mesmo arquivo com mais de 1 minuto, deixados por um processo que caiu. `mover` usa troca de nome; em outro disco, copia para `.<nome>.<pid>.<n>.sa-movendo` na pasta do destino, troca o nome para o destino e só depois apaga a origem. A cópia não usa o `fs.cpSync` do Node, que no Windows derruba o processo quando o caminho tem acento (veja `nucleo/cli-abrir-e-agente.md` R3). O nome da cópia parcial é de cada processo e de cada cópia: outro `mover` para o mesmo destino não mexe nela. Começa com ponto: as listagens de pastas e de arquivos não a mostram. Se a cópia falha, a parte copiada sai, a origem fica inteira e o erro sobe. Se o destino aparece durante a cópia (outro processo terminou o mesmo `mover`), ele não é trocado, a cópia parcial sai e a origem fica. A sobra de um processo que caiu sai na tentativa seguinte para o mesmo destino, e só se o processo do nome já não existe. Antes de a origem sair, a cópia vai para o disco: `fsync` de cada arquivo copiado e, no Mac e no Linux, de cada pasta da cópia e da pasta do destino depois da troca de nome. Assim, numa queda de energia, o item não fica vazio nos dois discos. Se um `fsync` da cópia falha, a cópia parcial sai, a origem fica e o erro sobe. Arquivo somente leitura perde o atributo só durante o `fsync`, porque no Windows o `fsync` pede um descritor de escrita. Se a origem não sai depois da troca de nome (no Windows, uma pasta em uso, como a de um terminal aberto nela), o destino fica completo e o erro é `ErroOrigemFicou`. Ele cita a origem e o destino e pede para apagar a origem à mão. Apagar arquivo ou pasta, aqui, no terminal e no gerenciador, passa por `apagar`: depois do `fs.rmSync`, confere que o caminho sumiu e, se não sumiu, apaga item por item, sem seguir atalho. No Windows, o `fs.rmSync` do Node 24.3 não apaga caminho com acento e não dá erro.
R8. Nome repetido na biblioteca ganha sufixo `-2`, `-3`.
R9. `biblioteca guardar|devolver <alvos>` aceita id, nome ou o fim do id (`:nome`). Com `--ia` de uma IA só, cada alvo tem de existir nela. Sem `--ia` ou com `--ia todas` (ou `all`), cada alvo vale na IA onde existe (prefixo `<ia>:` escolhe a IA). Alvo que não existe em nenhuma IA presente dá `Não achei "<alvo>"`; alvo ambíguo dentro de uma IA dá a lista dos ids. Nos dois casos o comando sai com 1 e nada muda, nem os outros alvos: todos são conferidos antes da primeira mudança.
R10. `--todos` em `guardar` leva tudo o que é gerenciável, ligado e com custo, menos os fixos. Plugin com hooks conta como fixo. Em `devolver`, devolve tudo.
R11. `--simular` mostra o que mudaria, sem mexer.
R12. Sobrando algo guardado, o roteador e o registro do conector são criados sozinhos. Biblioteca vazia e sem perfil ativo: o que foi criado sai, se a pessoa não mudou. Arquivo e JSON precisam estar iguais ao criado; no Codex, só o `command` da tabela é conferido.
R13. `biblioteca roteador` cria o roteador à mão e o anota em `criados`; ele sai sozinho como em R12. `--projeto` só vale no Cursor (vira regra do projeto).
R14. Saída 1 quando algum item deu erro.
R15. Sem ação, o comando lista. Apelidos: `adicionar`, `add` e `store` (guardar), `return` (devolver), `router` (roteador), `list` (listar). Ação desconhecida é erro de uso.
R16. Antes de regravar `~/.claude.json`, `~/.claude/settings.json`, `~/.cursor/mcp.json` ou o `config.toml` do Codex, a biblioteca lê o arquivo. Erro de leitura que não é arquivo ausente, JSON que o `JSON.parse` recusa (com comentário ou vírgula sobrando inclusive) e topo que não é objeto param a mudança daquele arquivo com um erro que cita o caminho, e o arquivo fica igual, byte a byte. Arquivo ausente vale como vazio. O BOM do começo sai antes do `JSON.parse`. No TOML só o erro de leitura conta.
R17. Antes de regravar um desses quatro arquivos, a biblioteca guarda `<arquivo>.sa-bak` com o conteúdo de antes e o mesmo modo. A cópia nasce na primeira gravação do arquivo em cada operação (uma chamada de `guardar`, `devolver`, `aplicarPerfil`, `restaurar` ou `garantirRoteador` do controlador) e troca a da operação anterior; as outras gravações da mesma operação não mexem nela. Arquivo que não existia não tem cópia.
R18. A `descricao` de um conector MCP não leva argumento nem endereço inteiro, que podem ter segredo. Por URL: a origem (esquema e host). Por comando: o executável e, para `npx`, `uvx`, `bunx` e `pnpm dlx`, o primeiro argumento que não é opção; para os outros (`docker`, `node <script>`), só o executável. `cmd /c npx ...` vale como o `npx ...` de dentro. É essa descrição que vai para o manifesto e para o `resumo` de `achar_skills`. Descrição já gravada com a linha inteira é trocada pela nova a cada leitura do manifesto.
R19. A biblioteca guarda o texto que leu de cada um desses quatro arquivos e, logo antes de trocar o arquivo (ou de apagá-lo, quando o arquivo é do Specialist Agent e ficou vazio na remoção do que ele criou), confere que ele ainda tem esse texto. Se outro programa gravou nele no meio (o Claude Code, por exemplo), a mudança daquele item para com um erro que cita o caminho e pede para tentar de novo: o arquivo fica como o outro programa deixou, sem cópia `.sa-bak` nova, a anotação sai do manifesto e, no conector JSON, a cópia da biblioteca é apagada. Arquivo que não existia na leitura e apareceu, ou que existia e sumiu, conta como mudado.

## Arquivos

- `packages/core/src/node/controlador/biblioteca.ts:93` — `ler`; `:99` — `lerEstrito`; `:119` — `guardar`; `:210` — `devolver`
- `packages/core/src/node/controlador/biblioteca.ts:268` — `criar`; `:339` — `removerCriados`; `:73` — `operacao`; `:403` — texto lido e gravação conferida
- `packages/core/src/node/controlador/arquivos.ts:37` — `lerTextoEstrito`; `:52` — `lerConfigJson`; `:105` — escrita com temporário; `:137` — `gravarConfig` e a cópia `.sa-bak`; `:220` — `ErroOrigemFicou`; `:279` — `mover`; `:321` — conferência de que o arquivo não mudou
- `packages/core/src/node/controlador/copiar.ts:87` — `copiarPasta`, que `mover` chama com `fsync`; `:48` — `fsyncArquivo`; `:68` — `fsyncPasta`
- `packages/core/src/node/controlador/apagar.ts:48` — `apagar`, que confere depois do `fs.rmSync` (R7)
- `packages/core/src/controlador/descricao-mcp.ts:30` — descrição do conector; `:56` — troca da descrição antiga
- `packages/core/src/node/controlador/controlador.ts:339` — `guardar`; `:362` — `resolverEntre`; `:384` — `devolver`
- `packages/cli/src/commands/biblioteca.ts:57` — comando

## Testes

- `packages/core/test/controlador-biblioteca.test.ts` — guardar e devolver nas quatro alavancas, `--simular` em `guardar`, alvo inexistente com `--ia`; `:276` — arquivo e manifesto ilegíveis, BOM, `.sa-bak` e modo (R3, R7, R16, R17); `:406` — alvos sem `--ia` (R9); `:525` — descrição sem segredo e conector guardado com modo 600 (R2, R18)
- `packages/core/test/gravacao-atomica.test.ts` — troca de nome, `fsync` antes dela, temporário que sai na falha, temporário órfão apagado, modo desde a criação e `mover` em outro disco com cópia que falha, com sobra de um processo que caiu, com a cópia de um processo vivo, com dois `mover` no mesmo destino, com a cópia parcial fora da listagem, com o `fsync` da cópia antes de a origem sair e com a origem que não sai depois da cópia, em `mover`, `guardar` e `devolver` (R4, R5, R7); arquivo que outro programa regravou entre a leitura e a gravação, nas alavancas `json`, `flag` e `toml`, em `guardar`, `devolver`, `criar`, `atualizarConector` e `removerCriados` (regravando e apagando) (R19)
- `packages/core/test/apagar.test.ts` — pasta com acento e espaço; com um `rmSync` que não apaga, a pasta item por item (arquivo somente leitura inclusive) e um arquivo só; caminho que não existe; atalho para fora sai como atalho e o alvo fica (R7)
- `packages/cli/test/controlador.test.ts` — terminal; `:180` — saída 1 com alvo inexistente ou ambíguo (R9)

## Falhas conhecidas

- R11 não vale em `biblioteca roteador --simular`: o comando cria o roteador assim mesmo (`packages/cli/src/commands/biblioteca.ts:64-70` não olha `flags.simular`; `packages/cli/src/args.ts:81` aceita a opção).
- R6 reformata o arquivo: JSON numa linha só volta com várias linhas e recuo de 2 espaços (`packages/core/src/node/controlador/biblioteca.ts:50`, `:52`); outra formatação fora do padrão de `JSON.stringify` se perde. O teste só cobre 2 espaços com LF.
- No Windows não há `fsync` de pasta (`packages/core/src/node/controlador/copiar.ts:68`): numa queda de energia logo depois de um `mover` para outro disco, a troca de nome da cópia pode não ter ficado, com a origem já apagada. A cópia inteira fica com o nome oculto `.<nome>.<pid>.<n>.sa-movendo`, e o próximo `mover` para o mesmo destino a apaga como sobra.
- Em outro disco, se o processo cai no meio da cópia, a cópia parcial (`.<nome>.<pid>.<n>.sa-movendo`, oculta) fica na pasta do destino até alguém mover de novo para o mesmo destino. Se o número do processo foi reaproveitado por outro programa, ela fica enquanto esse programa existir.
- No Codex, a tabela do conector criada sai mesmo se a pessoa mudou os `args`: só o `command` é comparado (`packages/core/src/node/controlador/biblioteca.ts:373`).
- A configuração do conector guardado (env, headers, tokens) fica em texto claro em `biblioteca/<ia>/mcp/*.json`, e o modo 600 de R2 não restringe nada no Windows (`packages/core/src/node/controlador/arquivos.ts:65`).
- `descricaoDeComando` devolve o campo `command` inteiro (`packages/core/src/controlador/descricao-mcp.ts:31`, `:43`). Configuração que põe os argumentos dentro de `command` leva a linha toda para a `descricao`, com o segredo, contra R18.
- `descricaoSemSegredo` separa a descrição por espaços a cada leitura do manifesto (`packages/core/src/controlador/descricao-mcp.ts:59`, `packages/core/src/node/controlador/biblioteca.ts:86`): executável com espaço no caminho (`C:\Program Files\...`) fica cortado no primeiro espaço.
- Não há trava: entre a conferência de R19 e a troca de nome sobra um instante sem proteção. Suspeita: uma sessão aberta do Claude Code pode regravar o `~/.claude.json` depois, por cima da mudança.
