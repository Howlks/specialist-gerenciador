#!/usr/bin/env node
// Looks for new and popular projects that are not in the catalog yet and writes
// a Markdown list for the curation. Nothing gets into the catalog on its own: the Action
// opens an issue and a person decides what is worth it.
//
// Usage: GITHUB_TOKEN=seu_token node scripts/discover.mjs > candidatos.md
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";
const catalog = JSON.parse(readFileSync(join(ROOT, "data/catalogo.json"), "utf8"));
const alreadyHas = new Set(catalog.itens.map((i) => i.repo.toLowerCase()));
const ignore = new Set(
  (() => {
    try {
      return JSON.parse(readFileSync(join(ROOT, "data/ignorados.json"), "utf8")).map((r) => r.toLowerCase());
    } catch {
      return [];
    }
  })(),
);

const day = (days) => new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
// Each search has a topic; the star threshold follows the showcase rule (500+)
const SEARCHES = [
  ["Claude Code", `topic:claude-code stars:>=500 pushed:>=${day(60)}`],
  ["Plugins do Claude Code", `topic:claude-code-plugin stars:>=300 pushed:>=${day(60)}`],
  ["Skills", `topic:claude-skills stars:>=300 pushed:>=${day(60)}`],
  ["Skills de agentes", `topic:agent-skills stars:>=500 pushed:>=${day(60)}`],
  ["Conectores MCP", `topic:mcp-server stars:>=1000 pushed:>=${day(60)}`],
  ["Novidades com Claude no nome", `claude in:name,description stars:>=1000 created:>=${day(120)}`],
  ["Voz", `topic:text-to-speech stars:>=2000 pushed:>=${day(60)}`],
  ["Vídeo", `topic:video-generation stars:>=2000 pushed:>=${day(60)}`],
];

async function search(q) {
  const resp = await fetch(`https://api.github.com/search/repositories?sort=stars&order=desc&per_page=30&q=${encodeURIComponent(q)}`, {
    headers: {
      accept: "application/vnd.github+json",
      "user-agent": "specialist-agent-catalogo",
      ...(TOKEN ? { authorization: `bearer ${TOKEN}` } : {}),
    },
  });
  if (!resp.ok) throw new Error(`Busca falhou (${resp.status}): ${q}`);
  return (await resp.json()).items || [];
}

const seen = new Set();
const sections = [];
for (const [tema, q] of SEARCHES) {
  let items = [];
  try {
    items = await search(q);
  } catch (error) {
    console.error(error.message);
  }
  const added = items.filter((r) => {
    const k = r.full_name.toLowerCase();
    if (r.fork || r.archived || alreadyHas.has(k) || ignore.has(k) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (added.length) sections.push({ tema, itens: added.slice(0, 8) });
  await new Promise((r) => setTimeout(r, 2200));
}

if (!sections.length) process.exit(0); // nothing new: the Action does not open an issue

const line = (r) =>
  `- [ ] [${r.full_name}](${r.html_url}) ★ ${r.stargazers_count.toLocaleString("pt-BR")} · ${r.license?.spdx_id || "sem licença"} · ` +
  `atualizado em ${r.pushed_at.slice(0, 10)}${r.description ? ` — ${r.description.replace(/\s+/g, " ").slice(0, 140)}` : ""}`;
console.log(`Projetos populares que ainda não estão no catálogo. Marque o que vale testar.

Para cada um: conferir o README, a licença e o jeito de instalar no Windows e no Mac. Se entrar, adicione em \`data/catalogo.json\` e rode \`npm run atualizar\`. Se não servir, coloque em \`data/ignorados.json\` para não aparecer de novo.
`);
for (const s of sections) console.log(`### ${s.tema}\n${s.itens.map(line).join("\n")}\n`);
