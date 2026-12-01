# Segurança

O Specialist Agent instala programas no computador das pessoas, então qualquer falha importa. Obrigado por avisar com cuidado.

*English below.*

## Como relatar

**Não abra issue pública** nem conte a falha nas Discussions.

1. Prefira o **relato privado** do GitHub: aba **Security > Report a vulnerability** neste repositório (<https://github.com/Howlks/specialist-gerenciador/security/advisories/new>).
2. Se o relato privado não estiver disponível, escreva para **hello@howlks.com** com o assunto "Segurança: Specialist Agent".

Conte o que acontece, os passos para repetir, a versão (`specialist-agent --versao`) e o sistema. Não mande dados pessoais de outras pessoas.

## O que esperar

- Resposta de recebimento em até 7 dias.
- Uma avaliação e um prazo de correção, combinados com você.
- Crédito no aviso de segurança e nas notas da versão, se você quiser.
- Quem pesquisa de boa-fé, sem acessar dados de outras pessoas e sem atrapalhar o serviço, não sofre nenhuma ação nossa.

## O que está no escopo

| Parte | Exemplos |
|---|---|
| Agente local e gerenciador (`apps/gerenciador`, `packages/cli`) | escutar fora de `127.0.0.1`, aceitar pedido sem o código secreto, instalar algo fora do catálogo ou sem confirmação, abrir arquivo para fora da pasta |
| Instaladores (`instalar.ps1`, `instalar.sh`) e atualização do agente | baixar de outro lugar, não conferir o sha256 |
| Site (`specialistagent.com.br`) | XSS, link que executa algo no computador, vazamento de dado do config |
| Catálogo (`data/catalogo.json`) | comando de instalação que faz algo diferente do que diz |
| Actions do repositório | segredo exposto, workflow que roda código de pull request de fora com permissão de escrita |

Fora do escopo: falhas dos **projetos de terceiros** listados no catálogo. Relate ao projeto original e avise a gente por e-mail para marcarmos o item ou tirá-lo do catálogo.

## Versões com correção

Só a versão mais nova da série 3.x recebe correções. O agente se atualiza sozinho; quem estiver numa versão antiga pode rodar de novo o comando de instalação do site.

---

## In English

Please **do not open a public issue**. Report privately through GitHub (**Security > Report a vulnerability**, <https://github.com/Howlks/specialist-gerenciador/security/advisories/new>) or, if that is not available, email **hello@howlks.com** with the subject "Security: Specialist Agent". We acknowledge reports within 7 days, agree on a fix timeline with you and credit you if you wish. Good-faith research that does not access other people's data or disrupt the service is welcome. In scope: the local agent and manager, the installers and self-update, the website, the catalog install commands and the repository workflows. Vulnerabilities in third-party projects listed in the catalog should be reported upstream; tell us so we can flag or remove the item. Only the latest 3.x release receives fixes.
