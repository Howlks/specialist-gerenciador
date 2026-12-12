# Brand in AI answers: Specialist Agent, 2026-12-12 (second run, package manager questions)

> Results vary by model, day and account. This is a snapshot, not a ranking, and nothing here guarantees the brand will appear in AI answers.

## Setup

- **Brand:** Specialist Agent (site https://specialistagent.com.br, npm package `specialist-agent`, repository Howlks/specialist-gerenciador)
- **Category:** package manager for AI coding agents (gerenciador de pacotes para agentes de IA): packs of skills, plugins, MCP servers and mods for Claude Code, Cursor and Codex
- **Market:** Brazil and English-speaking users; questions in Portuguese and English
- **Date:** 2026-12-12
- **Model:** the running model, a Claude model in Claude Code, with knowledge up to mid-2026
- **Pass B:** run, with the host's web search in standard mode (US results)
- **Known competitors given:** none
- **Why a second run on the same day:** the first report ([specialist-agent-2026-12-12.md](specialist-agent-2026-12-12.md)) asked about installing and securing items. This one asks the questions of the category the owner wants to own, "package manager for AI coding agents", so its 10 questions are new and the two reports are not comparable question by question. Question 7 of the first run is close to questions 3 and 5 here.

## Headline

Specialist Agent appeared in none of the 8 unbranded questions, in pass A or in pass B. In pass A the model knew nothing reliable about it. In pass B, the search for the domain returned nothing from specialistagent.com.br (job listings for "especialista" instead), and the only pages found about the product were the Snyk and Socket pages of the npm package, which still describe the old 2.x version ("36 agents and 32 skills"). The answers keep naming Vercel's `skills` CLI (skills.sh), Claude Code's own `/plugin` marketplace and `claude mcp add`, and a long tail of small package managers: pakx, agentpack, CraftDesk, skpm, one-skills-manager, toolkit-ai, add-mcp and ccpm. The recurring sources are project READMEs, PyPI and npm index pages (Socket, pkgstats), directories (mcpservers.org, ClaudSkills, claudemarket.ai, AlternativeTo) and, in Portuguese, the official Claude Code docs and Hora de Codar.

## Questions

1. Qual é um bom gerenciador de pacotes para o Claude Code? (unbranded)
2. Existe um gerenciador de skills para o Claude Code? (unbranded)
3. Is there a package manager for Claude Code skills? (unbranded)
4. How do I install and manage MCP servers in Claude Code with a manager tool? (unbranded)
5. What agent package managers install skills, plugins and MCP servers for Claude Code, Cursor and Codex? (unbranded)
6. Onde encontro packs de skills prontos para o Claude Code? (unbranded)
7. Is there one tool that installs skills, plugins and MCP servers for Claude Code, Cursor and Codex together? (unbranded)
8. What are the alternatives to the skills CLI (skills.sh) for managing agent skills? (unbranded)
9. What is Specialist Agent (specialistagent.com.br)? (branded)
10. Is Specialist Agent a package manager for Claude Code? (branded)

## Answers

### 1. Um gerenciador de pacotes para o Claude Code

**Pass A (no tools).** Claude Code has no npm-style package manager of its own: plugins come from marketplaces through `/plugin`, MCP servers through `claude mcp add`, and the community uses Claude Code Templates and the `skills` CLI.

- Appears: no · Position: not named
- Competitors named: Claude Code plugin marketplace, Claude Code Templates, `skills` CLI

**Pass B (web search).** No official package manager; the results split into installing the CLI itself (Homebrew, WinGet, npm), the `/plugin` marketplace, and the Everything Claude Code plugin that detects the project's npm, pnpm, yarn or bun.

- Appears: no · Position: not named
- Competitors named: Everything Claude Code, ccpm
- Sources cited: https://code.claude.com/docs/pt/setup, https://horadecodar.com.br/anthropic-ai-claude-code-npm/, https://code.claude.com/docs/pt/discover-plugins, https://lzw.me/docs/opencodedocs/pt/affaan-m/everything-claude-code/start/package-manager-setup/, https://docs.rs/crate/ccpm/0.2.0
- Problems: the Portuguese query is read as "how to install the Claude Code package"; the category word "gerenciador de pacotes" has no owner in Portuguese results

### 2. Um gerenciador de skills para o Claude Code

**Pass A.** Skills are folders in `~/.claude/skills` and `.claude/skills`; plugins bundle them, and the `skills` CLI installs and lists them.

- Appears: no · Position: not named
- Competitors named: `skills` CLI, Claude Code plugins

**Pass B.** No dedicated manager found; the answer points to `/plugin`, `/skills`, the skill folders, versioning skills in Git, and Superpowers as a plugin.

- Appears: no · Position: not named
- Competitors named: Superpowers
- Sources cited: https://code.claude.com/docs/pt/skills, https://horadecodar.com.br/repositorio-skills-claude-code/, https://horadecodar.com.br/skills-claude-code-ativar/, https://horadecodar.com.br/versionar-skills-claude-code-git/, https://www.robertodiasduarte.com.br/?p=108300

### 3. A package manager for Claude Code skills

**Pass A.** Vercel's `skills` CLI (skills.sh) is the closest thing; plugin marketplaces and Claude Code Templates also install skills.

- Appears: no · Position: not named
- Competitors named: `skills` CLI, Claude Code Templates

**Pass B.** Several community package managers: the Vercel `skills` CLI as the most established, CraftDesk, skpm, leeovery's Claude Manager, Skilldex, skillpkg and skill-manager.

- Appears: no · Position: not named
- Competitors named: `skills` CLI, CraftDesk, skpm, Claude Manager, Skilldex, skillpkg, skill-manager
- Sources cited: https://github.com/skpm-sh/cli, https://github.com/mofa-org/skillpkg, https://socket.dev/npm/package/craftdesk, https://packagist.org/packages/leeovery/claude-manager, https://www.pkgstats.com/pkg:skilldex-cli, https://claudskills.com/skills/package-management/

### 4. Install and manage MCP servers in Claude Code with a manager

**Pass A.** `claude mcp add` with a scope, `/mcp` to check, `.mcp.json` to share; the Smithery CLI and MCP directories for finding servers.

- Appears: no · Position: not named
- Competitors named: Smithery

**Pass B.** The official `claude mcp add`, then third-party batch installers: install-mcp-servers, ksamaschke's MCP Server Manager and mcp-manager (for Claude Desktop).

- Appears: no · Position: not named
- Competitors named: install-mcp-servers, MCP Server Manager for Claude, mcp-manager
- Sources cited: https://code.claude.com/docs/en/mcp, https://github.com/berrydev-ai/install-mcp-servers, https://mcpservers.org/servers/ksamaschke/claude-code-mcp-management, https://www.augmentcode.com/mcp/mcp-manager

### 5. Agent package managers for Claude Code, Cursor and Codex

**Pass A.** The `skills` CLI supports many agents; Smithery covers MCP servers across clients; each agent keeps its own plugin format.

- Appears: no · Position: not named
- Competitors named: `skills` CLI, Smithery

**Pass B.** pakx and agentpack install skills and MCP servers into several agents from one manifest; the `skills` CLI supports Claude Code, Codex and Cursor; the new Agent Plugins standard has Codex and Cursor but not Claude Code.

- Appears: no · Position: not named
- Competitors named: pakx, agentpack, `skills` CLI, Agent Plugins
- Sources cited: https://github.com/pakxdev/pakx, https://github.com/OlegHQ/agentpack, https://vercel.com/changelog/introducing-agent-plugins-1-0-0, https://flaviocopes.com/ai-glossary/agent-plugins/, https://blakecrosley.com/blog/agent-plugins-standard

### 6. Packs de skills prontos para o Claude Code

**Pass A.** Anthropic's skills repository, awesome-claude-code, Claude Code Templates (aitmpl.com) and plugin marketplaces.

- Appears: no · Position: not named
- Competitors named: Anthropic skills, awesome-claude-code, Claude Code Templates

**Pass B.** The search answered in Spanish: Superpowers as the most popular pack, the Tachyon-beep skillpacks marketplace, awesomeskills.dev, ClaudSkills, skillsmp.com and aitmpl.com.

- Appears: no · Position: not named
- Competitors named: Superpowers, Tachyon-beep skillpacks, awesomeskills.dev, ClaudSkills, skillsmp.com, aitmpl.com
- Sources cited: https://claudemarket.ai/plugins/tachyon-beep-skillpacks/muna-technical-writer, https://claudskills.com/skills/pattern-pack/, https://www.tecnoloblog.com/las-mejores-skills-para-claude-code/, https://heyclau.de/tags/capability-pack, https://www.awesomeskills.dev/es
- Problems: no Portuguese source about "packs"; the word "pack" in Portuguese has no owner

### 7. One tool for skills, plugins and MCP servers in the three agents

**Pass A.** No single standard: the `skills` CLI covers skills across agents and Smithery covers MCP servers; plugins differ by agent.

- Appears: no · Position: not named
- Competitors named: `skills` CLI, Smithery

**Pass B.** one-skills-manager as the closest match, toolkit-ai, add-mcp (MCP only), agent-toolkit-cli and `plugins`; vendors also ship their own installers per agent.

- Appears: no · Position: not named
- Competitors named: one-skills-manager, toolkit-ai, add-mcp, agent-toolkit-cli, plugins
- Sources cited: https://pypi.org/project/one-skills-manager/, https://raw.githubusercontent.com/barleviatias/toolkit-ai/HEAD/README.md, https://neon.com/blog/add-mcp, https://pypi.org/project/agent-toolkit-cli/1.6.0/, https://unpkg.com/plugins@1.3.1/README.md

### 8. Alternatives to the skills CLI

**Pass A.** Claude Code plugin marketplaces, Claude Code Templates, copying SKILL.md folders by hand, Smithery for MCP servers.

- Appears: no · Position: not named
- Competitors named: Claude Code Templates, Smithery

**Pass B.** git-skills-cli, skil, agent-skills-cli, skman, antfu's skills-cli, and the AlternativeTo page for skills.sh with GUI directories.

- Appears: no · Position: not named
- Competitors named: git-skills-cli, skil, agent-skills-cli, skman, skills-cli, OpenClaw Skills Directory, ClawSkill, Flint Skills Manager
- Sources cited: https://alternativeto.net/software/skills-sh/, https://github.com/antfu/skills-cli, https://socket.dev/npm/package/git-skills-cli, https://pypi.org/project/agent-skills-cli/, https://pypi.org/project/skman/0.1.2/, https://docs.rs/crate/skil/latest

### 9. What is Specialist Agent?

**Pass A.** No reliable knowledge of this product; the name reads like the generic idea of a "specialist agent".

- Appears: only because the question names it · Position: first
- How it is described: "no reliable information about this product"
- Problems: unknown to the model

**Pass B.** Nothing from specialistagent.com.br; an "AI Agent Specialist" portfolio, an agent-consulting form and job listings for "especialista".

- Appears: no · Position: not named
- Sources cited: https://micaelleos.github.io/en, https://form.jotform.com/261657050926056, https://www.vagas.com.br/vagas-de-especialista-em-sao-paulo
- Problems: the name collides with "especialista" and "AI agent specialist"; the site itself is not in the results (it showed a maintenance notice at the time)

### 10. Is Specialist Agent a package manager for Claude Code?

**Pass A.** No reliable knowledge; the model would say it cannot confirm and would suggest checking the npm page.

- Appears: only because the question names it · Position: first
- How it is described: "cannot confirm what it is"
- Problems: unknown to the model

**Pass B.** The Socket and Snyk pages of the npm package describe it as "an agent-and-skill installer for Claude Code, not a general package manager", with 36 agents and 32 skills and about 6 to 53 weekly downloads.

- Appears: yes · Position: first
- How it is described: "an agent-and-skill installer for Claude Code, not a general package manager", "36 agents and 32 skills"
- Competitors named: @webdevtoday/claude-agents, @lsendel/claude-agents, ccpm
- Sources cited: https://socket.dev/npm/package/specialist-agent, https://security.snyk.io/package/npm/specialist-agent
- Problems: outdated. npm serves 3.53.x, a package manager for Claude Code, Cursor and Codex; the "36 agents, 32 skills" text is from 2.x

## Facts check

Run on the local build of branch `v3` (commit 6ca7b2db0f), because the live site showed the maintenance notice that day. No page was crawled.

- **Home title:** `Specialist Agent`, the bare brand. Nothing on the home page, in its meta description or in the JSON-LD said "package manager"; the eyebrow said "Ready-made AI packs".
- **Descriptions:** nine pages (home, `/explore`, `/packs`, `/how-it-works`, `/create-skill`, `/setup`, `/community`, `/support`, `/badge`) shared the same slogan as their description.
- **Structured data:** one `WebApplication` block on every page; no `WebSite`, no breadcrumbs, no list of packs or items.
- **llms.txt:** present in the build, describing "a free, open source manager for AI coding tools"; no `llms-full.txt`.
- **robots.txt:** `User-agent: *`, `Allow: /` and the sitemap; no AI crawler blocked.
- **npm:** the package description is in Portuguese only.
- **Mismatch:** Socket and Snyk (question 10) still show the 2.x description.

The pull request opened with this report changes the title, the descriptions, the structured data, `llms.txt` (and adds `llms-full.txt`), the hero eyebrow, the slogan and the npm description so they name the category. The npm description reaches npm, Socket and Snyk only with the next published version.

## What may help

These are possibilities tied to what the answers showed, not promises.

1. Every unbranded answer named the category in words the site did not use ("package manager", "skills manager", "gerenciador de pacotes"). Using those words in the home title, the meta description, the structured data and `llms.txt`, as the pull request does, may help engines and models match the site to these questions.
2. The answers leaned on directories and indexes: mcpservers.org, ClaudSkills, claudemarket.ai, awesomeskills.dev, AlternativeTo (its skills.sh alternatives page) and the awesome lists. Being listed where their rules allow may be worth trying, since that is where pass B looked.
3. The only third-party pages about the product (Socket, Snyk) describe 2.x. Publishing a new npm version with the English description may let those indexes refresh on their own schedule.
4. Questions 3, 5, 7 and 8 compare tools by name (`skills` CLI, pakx, one-skills-manager). A plain comparison page in the buyer's words, Specialist Agent next to the `skills` CLI and the Claude Code `/plugin` marketplace, may help.
5. "Specialist Agent" alone still collides with "especialista" and "AI agent specialist". Writing the brand together with the category in titles, the README and posts may reduce the confusion.

> Results vary by model, day and account. This is a snapshot, not a ranking, and nothing here guarantees the brand will appear in AI answers.
