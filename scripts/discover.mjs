#!/usr/bin/env node
// Looks for new and popular projects that are not in the catalog yet and writes
// a Markdown list for the curation. Nothing gets into the catalog on its own: the Action
// opens an issue and a person decides what is worth it.
//
// Usage: GITHUB_TOKEN=seu_token node scripts/discover.mjs > candidatos.md
// Exits with 1 when every search fails (API limit or token), so the Action goes red instead of looking like "no candidate".
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const day = (days, now) => new Date(now - days * 864e5).toISOString().slice(0, 10);
// Each search has a topic and a star floor. The showcase bar is 500 (docs/CURATION.md); plugins and skills start at 300
// because they are recent by nature, like mods: they may enter earlier, with the new-project warning (novo finding).
export const searches = (now = Date.now()) => [
  // The topic is the heading in the issue: English first, then the Portuguese translation (github-surfaces R1).
  ["Claude Code", `topic:claude-code stars:>=500 pushed:>=${day(60, now)}`],
  ["Claude Code plugins · Plugins do Claude Code", `topic:claude-code-plugin stars:>=300 pushed:>=${day(60, now)}`],
  ["Skills", `topic:claude-skills stars:>=300 pushed:>=${day(60, now)}`],
  ["Agent skills · Skills de agentes", `topic:agent-skills stars:>=500 pushed:>=${day(60, now)}`],
  ["MCP connectors · Conectores MCP", `topic:mcp-server stars:>=1000 pushed:>=${day(60, now)}`],
  ["New, with Claude in the name · Novidades com Claude no nome", `claude in:name,description stars:>=1000 created:>=${day(120, now)}`],
  ["Voice · Voz", `topic:text-to-speech stars:>=2000 pushed:>=${day(60, now)}`],
  ["Video · Vídeo", `topic:video-generation stars:>=2000 pushed:>=${day(60, now)}`],
];

async function search(q, { token, fetchFn }) {
  const resp = await fetchFn(`https://api.github.com/search/repositories?sort=stars&order=desc&per_page=30&q=${encodeURIComponent(q)}`, {
    headers: {
      accept: "application/vnd.github+json",
      "user-agent": "specialist-agent-catalogo",
      ...(token ? { authorization: `bearer ${token}` } : {}),
    },
  });
  if (!resp.ok) throw new Error(`Search failed (${resp.status}): ${q}`);
  return (await resp.json()).items || [];
}

/**
 * Picks up to perTheme candidates per theme. Only a project already shown in an earlier theme counts as a repeat:
 * one past the cut of a theme can still show in a later one.
 * results = [{ tema, itens, erro }]. Returns { sections, failed } (failed = the themes whose search had an error).
 */
export function pickSections(results, { alreadyHas = new Set(), ignore = new Set(), perTheme = 8 } = {}) {
  const shown = new Set();
  const sections = [];
  const failed = [];
  for (const { tema, itens = [], erro } of results) {
    if (erro) failed.push(tema);
    const kept = itens
      .filter((r) => {
        const k = r.full_name.toLowerCase();
        return !(r.fork || r.archived || alreadyHas.has(k) || ignore.has(k) || shown.has(k));
      })
      .slice(0, perTheme);
    for (const r of kept) shown.add(r.full_name.toLowerCase());
    if (kept.length) sections.push({ tema, itens: kept });
  }
  return { sections, failed };
}

const line = (r) =>
  `- [ ] [${r.full_name}](${r.html_url}) ★ ${r.stargazers_count.toLocaleString("en-US")} · ${r.license?.spdx_id || "no license · sem licença"} · ` +
  `updated · atualizado ${r.pushed_at.slice(0, 10)}${r.description ? ` — ${r.description.replace(/\s+/g, " ").slice(0, 140)}` : ""}`;

/** The issue text, English first and then Portuguese, or "" when there is no candidate (the Action does not open an issue). */
export function issueBody({ sections, failed }) {
  if (!sections.length) return "";
  const parts = [
    `Popular projects that are not in the catalog yet. Check the ones worth testing.

For each one: check the README, the license and the way to install on Windows and Mac. If it gets in, add it to \`data/catalogo.json\` and run \`npm run update-stats\`. If it does not fit, put it in \`data/ignorados.json\` so it does not show again.

---

Projetos populares que ainda não estão no catálogo. Marque o que vale testar.

Para cada um: conferir o README, a licença e o jeito de instalar no Windows e no Mac. Se entrar, adicione em \`data/catalogo.json\` e rode \`npm run update-stats\`. Se não servir, coloque em \`data/ignorados.json\` para não aparecer de novo.
`,
  ];
  if (failed.length) parts.push(`${failed.length} search(es) failed · ${failed.length} busca(s) falharam: ${failed.join(", ")}\n`);
  for (const s of sections) parts.push(`### ${s.tema}\n${s.itens.map(line).join("\n")}\n`);
  return parts.join("\n");
}

/** What the script does with the results: the exit code and the text it prints. Every search failed: exit 1. */
export function outcome(picked, total) {
  if (total > 0 && picked.failed.length === total) return { code: 1, text: "", error: "Every search failed (API limit or token)." };
  return { code: 0, text: issueBody(picked), error: "" };
}

export async function runSearches({ token = "", fetchFn = fetch, wait = 2200, now = Date.now(), log = console.error } = {}) {
  const results = [];
  for (const [tema, q] of searches(now)) {
    try {
      results.push({ tema, itens: await search(q, { token, fetchFn }) });
    } catch (error) {
      log(error.message);
      results.push({ tema, itens: [], erro: error.message });
    }
    if (wait) await new Promise((r) => setTimeout(r, wait));
  }
  return results;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const catalog = JSON.parse(readFileSync(join(ROOT, "data/catalogo.json"), "utf8"));
  const alreadyHas = new Set(catalog.itens.map((i) => i.repo.toLowerCase()));
  let ignored = [];
  try {
    ignored = JSON.parse(readFileSync(join(ROOT, "data/ignorados.json"), "utf8")).map((r) => r.toLowerCase());
  } catch {
    ignored = [];
  }
  const results = await runSearches({ token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "" });
  const { code, text, error } = outcome(pickSections(results, { alreadyHas, ignore: new Set(ignored) }), results.length);
  if (error) console.error(error);
  if (text) console.log(text);
  process.exitCode = code;
}
