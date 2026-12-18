# Segurança

O Specialist Agent instala programas no computador das pessoas, então qualquer falha importa. Obrigado por relatar com cuidado.

*In English: [SECURITY.md](SECURITY.md) (a versão de referência).*

## Como relatar

**Não abra uma issue pública** nem descreva a falha nas Discussions.

1. Prefira o **relato privado** do GitHub: a aba **Security > Report a vulnerability** deste repositório (<https://github.com/Howlks/specialist-gerenciador/security/advisories/new>).
2. Se o relato privado não estiver disponível, escreva para **hello@howlks.com** com o assunto "Security: Specialist Agent".

Descreva o que acontece, os passos para reproduzir, a versão (`specialist-agent --version`) e o sistema. Não mande dados pessoais de outras pessoas.

## O que esperar

- Confirmação de recebimento em até 7 dias.
- Uma avaliação e um prazo para a correção, combinados com você.
- Crédito no aviso de segurança e nas notas da versão, se você quiser.
- Quem pesquisa de boa-fé, sem acessar dados de outras pessoas e sem atrapalhar o serviço, não sofre nenhuma ação da nossa parte.

## O que está no escopo

| Parte | Exemplos |
|---|---|
| Agente local e gerenciador (`apps/manager`, `packages/cli`) | escutar fora de `127.0.0.1`, aceitar um pedido sem o código secreto, instalar algo fora do catálogo ou sem confirmação, abrir um arquivo fora da pasta |
| Instaladores (`install.ps1`, `install.sh`) e atualização do próprio agente | baixar de outro lugar, não conferir o sha256 |
| Site (`specialistagent.com.br`) | XSS, um link que roda algo no computador, vazamento de dados de configuração |
| Catálogo (`data/catalog.json`) | um comando de instalação que faz algo diferente do que diz |
| Actions do repositório | segredo exposto, um workflow que roda código de um pull request de fora com permissão de escrita |

Fora do escopo: falhas nos **projetos de terceiros** listados no catálogo. Relate ao projeto original e avise a gente por e-mail para sinalizarmos o item ou tirá-lo do catálogo.

## Versões que recebem correção

Só a versão mais nova da série 3.x recebe correções. O agente se atualiza sozinho; quem está numa versão antiga pode rodar de novo o comando de instalação do site.
