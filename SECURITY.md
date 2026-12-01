# Security

Specialist Agent installs programs on people's computers, so any flaw matters. Thank you for reporting with care.

*Resumo em português no fim.*

## How to report

**Do not open a public issue** or describe the flaw in Discussions.

1. Prefer GitHub's **private reporting**: the **Security > Report a vulnerability** tab in this repository (<https://github.com/Howlks/specialist-gerenciador/security/advisories/new>).
2. If private reporting is not available, write to **hello@howlks.com** with the subject "Security: Specialist Agent".

Describe what happens, the steps to reproduce, the version (`specialist-agent --versao`) and the system. Do not send other people's personal data.

## What to expect

- Acknowledgment within 7 days.
- An assessment and a fix timeline, agreed with you.
- Credit in the security advisory and in the release notes, if you want it.
- Anyone researching in good faith, without accessing other people's data and without disrupting the service, faces no action from us.

## What is in scope

| Part | Examples |
|---|---|
| Local agent and manager (`apps/gerenciador`, `packages/cli`) | listening outside `127.0.0.1`, accepting a request without the secret code, installing something outside the catalog or without confirmation, opening a file outside the folder |
| Installers (`instalar.ps1`, `instalar.sh`) and agent self-update | downloading from somewhere else, not checking the sha256 |
| Site (`specialistagent.com.br`) | XSS, a link that runs something on the computer, leaking config data |
| Catalog (`data/catalogo.json`) | an install command that does something different from what it says |
| Repository Actions | exposed secret, a workflow that runs code from an outside pull request with write permission |

Out of scope: flaws in the **third-party projects** listed in the catalog. Report them to the original project and let us know by email so we can flag the item or remove it from the catalog.

## Versions that get fixes

Only the newest version of the 3.x series gets fixes. The agent updates itself; anyone on an old version can run the install command from the site again.

---

## Em português

**Não abra issue pública.** Relate em particular pelo GitHub (**Security > Report a vulnerability**, <https://github.com/Howlks/specialist-gerenciador/security/advisories/new>) ou, se não estiver disponível, escreva para **hello@howlks.com** com o assunto "Segurança: Specialist Agent". Respondemos o recebimento em até 7 dias, combinamos o prazo de correção com você e damos o crédito, se você quiser. Pesquisa de boa-fé, sem acessar dados de outras pessoas e sem atrapalhar o serviço, é bem-vinda. No escopo: o agente local e o gerenciador, os instaladores e a atualização do agente, o site, os comandos de instalação do catálogo e os workflows do repositório. Falhas em projetos de terceiros do catálogo devem ser relatadas ao projeto original; avise a gente para marcarmos ou tirarmos o item. Só a versão mais nova da série 3.x recebe correções.
