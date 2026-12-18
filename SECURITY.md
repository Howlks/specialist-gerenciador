# Security

Specialist Agent installs programs on people's computers, so any flaw matters. Thank you for reporting with care.

*Em português: [SECURITY.pt-BR.md](SECURITY.pt-BR.md).*

## How to report

**Do not open a public issue** or describe the flaw in Discussions.

1. Prefer GitHub's **private reporting**: the **Security > Report a vulnerability** tab in this repository (<https://github.com/Howlks/specialist-gerenciador/security/advisories/new>).
2. If private reporting is not available, write to **hello@howlks.com** with the subject "Security: Specialist Agent".

Describe what happens, the steps to reproduce, the version (`specialist-agent --version`) and the system. Do not send other people's personal data.

## What to expect

- Acknowledgment within 7 days.
- An assessment and a fix timeline, agreed with you.
- Credit in the security advisory and in the release notes, if you want it.
- Anyone researching in good faith, without accessing other people's data and without disrupting the service, faces no action from us.

## What is in scope

| Part | Examples |
|---|---|
| Local agent and manager (`apps/manager`, `packages/cli`) | listening outside `127.0.0.1`, accepting a request without the secret code, installing something outside the catalog or without confirmation, opening a file outside the folder |
| Installers (`install.ps1`, `install.sh`) and agent self-update | downloading from somewhere else, not checking the sha256 |
| Site (`specialistagent.com.br`) | XSS, a link that runs something on the computer, leaking config data |
| Catalog (`data/catalog.json`) | an install command that does something different from what it says |
| Repository Actions | exposed secret, a workflow that runs code from an outside pull request with write permission |

Out of scope: flaws in the **third-party projects** listed in the catalog. Report them to the original project and let us know by email so we can flag the item or remove it from the catalog.

## Versions that get fixes

Only the newest version of the 3.x series gets fixes. The agent updates itself; anyone on an old version can run the install command from the site again.
