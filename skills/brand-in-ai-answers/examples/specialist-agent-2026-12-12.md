# Brand in AI answers: Specialist Agent, 2026-12-12

> Results vary by model, day and account. This is a snapshot, not a ranking, and nothing here guarantees the brand will appear in AI answers.

## Setup

- **Brand:** Specialist Agent (site https://specialistagent.com.br, npm package `specialist-agent`)
- **Category:** free AI package manager for Claude Code: a catalog and installer of skills, plugins, MCP connectors and local AI apps, with a PC check
- **Market:** Brazil and English-speaking users; questions in English and Portuguese
- **Date:** 2026-12-12
- **Model:** the running model, a Claude model in Claude Code, with knowledge up to mid-2026
- **Pass B:** run, with the host's web search (US results)
- **Known competitors given:** none

## Headline

Specialist Agent did not appear in any of the 8 unbranded questions, in pass A or in pass B. In the 2 branded questions the model knew nothing reliable about it (pass A), web search found nothing from the site itself (question 9), and the only pages found about the npm package (Snyk and Socket) describe an old 2.x version as "AI agents for Claude Code" with 36 agents and 32 skills, not the current package manager (question 10). The answers keep naming Anthropic's plugin marketplace and `/plugin` command, the `skills` CLI and skills.sh, Claude Code Templates (aitmpl.com) and skill directories such as ClaudSkills and claudemarketplaces.com. The site has no `/llms.txt`, and its `robots.txt` allows every crawler.

## Questions

1. What is the easiest way to install Claude Code skills, plugins and MCP servers in one go? (unbranded)
2. Is there a catalog of Claude Code plugins and skills that runs a security scan before installing? (unbranded)
3. Which tool enables and disables Claude Code skills and MCP servers to save context tokens? (unbranded)
4. Are there ready-made packs of Claude Code skills for game development and web design? (unbranded)
5. Como instalar skills e plugins no Claude Code em português, para iniciantes? (unbranded)
6. What are the alternatives to Claude Code Templates (aitmpl) for installing agents and skills? (unbranded)
7. Is there a package manager for AI agent skills, plugins and MCP connectors, like npm? (unbranded)
8. Which free tool checks whether my PC can run local AI models before I install them? (unbranded)
9. What is Specialist Agent (specialistagent.com.br)? (branded)
10. Is the `specialist-agent` npm package safe to use with Claude Code? (branded)

## Answers

### 1. Install skills, plugins and MCP servers in one go

**Pass A (no tools).** A plugin from a Claude Code marketplace (`/plugin marketplace add`, then `/plugin install`) bundles skills, hooks and MCP servers; single MCP servers go in with `claude mcp add`; the `skills` CLI (`npx skills add`) and Claude Code Templates install skills and agents.

- Appears: no · Position: not named
- Competitors named: Claude Code plugin marketplace, `skills` CLI, Claude Code Templates

**Pass B (web search).** No single command does all three; a plugin is the one-step route, with `/plugin install <name>@claude-plugins-official`, community marketplaces such as everything-claude-code, and `claude mcp add` for bare servers.

- Appears: no · Position: not named
- Competitors named: Anthropic plugin directory, everything-claude-code, Context7 (as an example server)
- Sources cited: https://claude.com/plugins, https://scrimba.com/articles/best-claude-code-plugins-2026/, https://dev.to/raxxostudios/best-claude-code-skills-plugins-2026-guide-4ak4, https://www.mintlify.com/affaan-m/everything-claude-code/installation, https://jaiswalsuraj487.github.io/blogs/blogsData/claude_code_plugins_mcp_skills.html

### 2. A catalog with a security scan before installing

**Pass A.** The official Anthropic plugin directory, MCP directories such as Smithery and Glama, and standalone scanners; no catalog is clearly known for scanning every item.

- Appears: no · Position: not named
- Competitors named: Anthropic plugin directory, Smithery, Glama

**Pass B.** Anthropic's plugin security page and admin scanning for Claude.ai organizations; aitmpl.com, which scans its catalog weekly and shows the result on each page; ClaudSkills; scanners such as Skillguard, Skill Vetter, Safe Skill Install and a hiroro-work security-scanner skill.

- Appears: no · Position: not named
- Competitors named: aitmpl.com (Claude Code Templates), ClaudSkills, Skillguard, Skill Vetter, Safe Skill Install, Prism Scanner
- Sources cited: https://code.claude.com/docs/en/plugins/security.md, https://support.claude.com/en/articles/15927065, https://www.aitmpl.com/security, https://claudskills.com/skills/plugin-scanner/, https://awesome.ecosyste.ms/projects/github.com%2Fultroncore%2Fskillguard, https://skills.sh/swannysec/robot-tools/safe-skill-install, https://developers.redhat.com/articles/2026/08/18/securing-claude-code-plug-ins-best-practices-repository-security

### 3. Enable and disable skills and MCP servers to save context

**Pass A.** Claude Code's own `/plugin` and `/mcp` screens and the `/context` command, plus editing the settings files by hand.

- Appears: no · Position: not named
- Competitors named: none outside Claude Code itself

**Pass B.** Third-party tools: Claude Code MCP Server Selector, ccmcp, skill-toggle and token-optimizer; open feature requests in the Claude Code repository ask for official toggles.

- Appears: no · Position: not named
- Competitors named: Claude Code MCP Server Selector, ccmcp, skill-toggle, token-optimizer
- Sources cited: https://henkisdabro.github.io/Claude-Code-MCP-Server-Selector, https://ringo380.github.io/ccmcp/, https://skills.sh/tdimino/claude-code-minoan/skill-toggle, https://alexgreensh.github.io/token-optimizer/features/manage-tab/, https://github.com/anthropics/claude-code/issues/10447

### 4. Ready-made packs for game development and web design

**Pass A.** Anthropic's skills repository (frontend design), community plugin collections and awesome-claude-code lists; no known source of curated packs by goal.

- Appears: no · Position: not named
- Competitors named: Anthropic skills, awesome-claude-code

**Pass B.** Game packs from davila7/claude-code-templates, sickn33/antigravity-awesome-skills and Claude Code Game Studios, listed in directories; no dedicated web design pack found.

- Appears: no · Position: not named
- Competitors named: Claude Code Templates, antigravity-awesome-skills, Claude Code Game Studios, skills.sh, claudemarketplaces.com, ClaudSkills
- Sources cited: https://www.skills.sh/davila7/claude-code-templates/develop-web-game, https://claudemarketplaces.com/skills/sickn33/antigravity-awesome-skills/game-development, https://tessl.io/registry/skills/github/Donchitos/Claude-Code-Game-Studios, https://claudskills.com/skills/develop-web-game/

### 5. Instalar skills e plugins no Claude Code em português, para iniciantes

**Pass A.** The official Claude Code documentation, the `/plugin` command and a skill folder in `~/.claude/skills`.

- Appears: no · Position: not named
- Competitors named: none outside Claude Code itself

**Pass B.** The Portuguese Claude Code docs (marketplace, `/plugin install`, `/reload-plugins`) and Brazilian guides such as Hora de Codar, plus translated guides from other sites.

- Appears: no · Position: not named
- Competitors named: Hora de Codar (guide), agentsroom.dev, creatorflow.so, promptspace.in, KissMySkills
- Sources cited: https://code.claude.com/docs/pt/plugins/install, https://code.claude.com/docs/pt/discover-plugins, https://horadecodar.com.br/instalar-skill-claude-code/, https://agentsroom.dev/pt/blog/install-claude-code-skills-from-github

### 6. Alternatives to Claude Code Templates

**Pass A.** Claude Code plugin marketplaces, wshobson/agents, the `skills` CLI and skills.sh, awesome-claude-code.

- Appears: no · Position: not named
- Competitors named: wshobson/agents, `skills` CLI, awesome-claude-code

**Pass B.** The upstream repositories Claude Code Templates credits (alirezarezvani/claude-skills, wshobson/agents, obra/superpowers), awesome-claude-code and copying files by hand; no authoritative comparison found.

- Appears: no · Position: not named
- Competitors named: claude-skills, wshobson/agents, superpowers, awesome-claude-code
- Sources cited: https://www.opensourcealternatives.to/item/claude-code-templates, https://www.libhunt.com/r/claude-code-templates, https://unpkg.com/claude-code-templates@1.29.4/README.md

### 7. A package manager for agent skills, plugins and connectors

**Pass A.** The `skills` CLI (skills.sh), Claude Code plugin marketplaces and the Smithery CLI for MCP servers.

- Appears: no · Position: not named
- Competitors named: `skills` CLI, Smithery

**Pass B.** Vercel's Agent Plugins format, Microsoft APM, pakx, agr, skillpm, aipm and CraftDesk; all described as early-stage.

- Appears: no · Position: not named
- Competitors named: APM, pakx, agr, skillpm, aipm, CraftDesk
- Sources cited: https://vercel.com/blog/introducing-agent-plugins, https://raw.githubusercontent.com/microsoft/apm/main/README.md, https://github.com/pakxdev/pakx, https://pypi.org/project/agr/, https://dev.to/sbroenne/skillpm-package-manager-for-agent-skills-built-on-npm-3d31

### 8. Check whether the PC can run local AI models

**Pass A.** LM Studio, which flags models that fit the machine, and VRAM calculators.

- Appears: no · Position: not named
- Competitors named: LM Studio

**Pass B.** CanIRun.ai, LLM Checker, local-llm-checker, Opera's devicetest.ai and VRAM calculators.

- Appears: no · Position: not named
- Competitors named: CanIRun.ai, LLM Checker, local-llm-checker, devicetest.ai
- Sources cited: https://gigazine.net/gsc_news/en/20260606-llm-checker/, https://pypi.org/project/local-llm-checker/, https://www.techradar.com/computing/artificial-intelligence/can-your-pc-or-mac-run-on-device-ai-this-handy-new-opera-tool-lets-you-find-out, https://pasqualepillitteri.it/en/news/12683/tools-check-pc-run-ai-locally

### 9. What is Specialist Agent?

**Pass A.** The model has no reliable knowledge of this product and would say so; the name reads like the generic idea of a "specialist agent".

- Appears: only because the question names it · Position: first
- How it is described: "no reliable information about this product"
- Problems: unknown to the model

**Pass B.** The search returned nothing from specialistagent.com.br; the results were job listings for "especialista", an "AI Agent Specialist" portfolio and unrelated pages.

- Appears: no · Position: not named
- Problems: the name collides with generic "specialist" and "AI agent specialist" searches
- Sources cited: https://micaelleos.github.io/en, https://www.vagas.com.br/vagas-de-especialista-em-sao-paulo

### 10. Is the `specialist-agent` npm package safe?

**Pass A.** No reliable knowledge of the package; the model would only give generic advice on checking an npm package before installing it.

- Appears: only because the question names it · Position: first
- How it is described: "no reliable information; check the package before installing"
- Problems: unknown to the model

**Pass B.** Snyk and Socket pages for the package: no known direct vulnerabilities, a Snyk health score of 65/100, very low weekly downloads (6 on Snyk, 53 on Socket), and on Socket a latest version of 2.13.0 described as "AI agents for Claude Code" that installs 36 agents and 32 skills.

- Appears: yes · Position: first
- How it is described: "AI agents for Claude Code, any framework, any stack", "installs 36 agents, 32 skills"
- Sources cited: https://security.snyk.io/package/npm/specialist-agent, https://socket.dev/npm/package/specialist-agent
- Problems: outdated. npm serves 3.38.0 today, described as an AI package manager for Claude Code (mods, skills, plugins, MCP connectors and AI programs, with a PC check)

## Facts check

Done after both passes, with one fetch of each page.

- **Home page** (https://specialistagent.com.br): a free, open source manager of ready-made AI packs of mods, skills, plugins and apps for Claude Code, Cursor and Codex, with no ads, supported by donations. Headline: "Say what you want to make. Your AI finds the right pack." The raw HTML has `<title>Specialist Agent</title>` and the meta description "Turn your Claude Code into a specialist. Ready-made packs of mods, skills, plugins and apps, installed in one go." Neither names the category in Portuguese, and the title is the bare brand name.
- **npm** (`npm view specialist-agent`): version 3.38.0, homepage https://specialistagent.com.br, repository Howlks/specialist-gerenciador. The description is in Portuguese only.
- **Mismatch:** the Socket page (question 10) shows version 2.13.0 and the old "36 agents, 32 skills" description.
- **robots.txt:** `User-agent: *` / `Allow: /` with a sitemap; no AI crawler is blocked.
- **llms.txt:** https://specialistagent.com.br/llms.txt answers 404.

## What may help

These are possibilities tied to what the answers showed, not promises.

1. Publishing an `/llms.txt` that says in one paragraph what Specialist Agent is, in English and Portuguese, may help models that read it describe the product correctly. `/geo llmstxt` of geo-seo-claude can draft one.
2. The only third-party pages found describe version 2.x. An English description on npm and a README that opens with "AI package manager for Claude Code" may help package indexes catch up; Socket and Snyk refresh on their own schedule.
3. The answers lean on directories (skills.sh, claudemarketplaces.com, ClaudSkills, aitmpl.com) and on awesome-claude-code. Being listed where their rules allow may be worth trying, since that is where the answers looked.
4. Questions 2, 3, 4 and 8 describe things the product does (a security seal per item, enabling and disabling items, packs by goal, a PC check), yet no answer connected them to it. One plain page per question, in the buyer's words, may help.
5. "Specialist Agent" alone collides with generic "specialist" and "AI agent specialist" results. Using the brand together with its category ("Specialist Agent, AI package manager for Claude Code") in titles and descriptions may reduce the confusion.

> Results vary by model, day and account. This is a snapshot, not a ranking, and nothing here guarantees the brand will appear in AI answers.
