#!/usr/bin/env node
// Social links: reads the open issues with the labels "social" and "approved" (or its earlier name "aprovado") and writes
// data/social.json with only what the item page needs (item, address, title and author), checked against the catalog.
// Same moderation as the tips (scripts/tips.mjs). An approved "Request removal" issue (label "link-removal") blocks its
// address for as long as it stays open, whoever suggests it again. docs/specs/operations/social-links.md
// Usage: GITHUB_TOKEN=... node scripts/social.mjs [--check-links]
//   --check-links   also asks each network if the page still exists; missing on two different days, the link is hidden
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseAbout } from "../packages/core/src/community-tips.ts";
import { checkSocial, cleanLine, socialUrl, SOCIAL_AUTHOR_MAX, SOCIAL_TITLE_MAX, SOCIAL_TITLE_MIN } from "../packages/core/src/social-links.ts";
import { needsReview, repository, searchIssues } from "./community.mjs";
import { ABOUT_HEADING, bodySection } from "./tips.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = join(ROOT, "data/social.json");

/** The forms' field labels (.github/ISSUE_TEMPLATE/social-link.yml and link-removal.yml). */
export const LINK_HEADING = "Address · Endereço";
export const TITLE_HEADING = "Title · Título";
export const AUTHOR_HEADING = "Who made it · Quem fez";

const labelsOf = (i) => (Array.isArray(i?.rotulos) ? i.rotulos : []).map((l) => String(l).toLowerCase());
const firstLine = (text) => text.split("\n").map((l) => l.trim()).find(Boolean) ?? "";
const linkOf = (i) => socialUrl(firstLine(bodySection(i.body, LINK_HEADING)))?.url ?? "";

/** The addresses that an approved removal request blocks. */
export const removedUrls = (issues) =>
  new Set((Array.isArray(issues) ? issues : []).filter((i) => i && !i.pull_request && labelsOf(i).includes("link-removal") && !needsReview(i)).map(linkOf).filter(Boolean));

/**
 * The links that may go out: approved suggestions not edited after the approval, about an item of the catalog, on a known
 * network, not removed. The result of the last link check comes from `previous` (the current data/social.json).
 */
export function buildSocial(issues, itemExists, previous = null) {
  const removed = removedUrls(issues);
  const before = new Map((previous?.links ?? []).map((l) => [l.url, l]));
  const links = [];
  for (const i of Array.isArray(issues) ? issues : []) {
    const labels = labelsOf(i);
    if (!i || i.pull_request || !labels.includes("social") || labels.includes("link-removal") || needsReview(i)) continue;
    const about = parseAbout(firstLine(bodySection(i.body, ABOUT_HEADING)));
    const url = linkOf(i);
    if (!about || !url || removed.has(url)) continue;
    links.push({
      number: Number(i.number) || 0,
      item: about.id,
      url,
      title: cleanLine(bodySection(i.body, TITLE_HEADING), SOCIAL_TITLE_MIN, SOCIAL_TITLE_MAX),
      author: cleanLine(bodySection(i.body, AUTHOR_HEADING), 2, SOCIAL_AUTHOR_MAX),
      failingSince: before.get(url)?.failingSince ?? "",
      dead: before.get(url)?.dead === true,
    });
  }
  return { version: 1, links: checkSocial(links, itemExists) };
}

/** Where to ask if a page exists. The networks with a public oEmbed address answer there; the others, on the page. */
export function checkAddress(url) {
  const network = socialUrl(url)?.network;
  const q = encodeURIComponent(url);
  if (network === "youtube") return `https://www.youtube.com/oembed?format=json&url=${q}`;
  if (network === "x") return `https://publish.x.com/oembed?omit_script=1&url=${q}`;
  if (network === "tiktok") return `https://www.tiktok.com/oembed?url=${q}`;
  return url;
}

/** "ok", "dead" (404 or 410, or 400 from an oEmbed address) or "unknown": a block, a limit or an outage proves nothing. */
export async function linkState(url, f = globalThis.fetch) {
  const address = checkAddress(url);
  try {
    const r = await f(address, { headers: { "user-agent": "specialist-agent-links" }, signal: AbortSignal.timeout(15_000) });
    await r.body?.cancel();
    if (r.ok) return "ok";
    return r.status === 404 || r.status === 410 || (r.status === 400 && address !== url) ? "dead" : "unknown";
  } catch {
    return "unknown";
  }
}

/** The links after today's check. Dead only when it was already failing on an earlier day; found again, it comes back. */
export async function checkLinks(links, { f = globalThis.fetch, today = new Date().toISOString().slice(0, 10) } = {}) {
  const out = [];
  for (const l of links) {
    const state = await linkState(l.url, f);
    if (state === "ok") out.push({ ...l, failingSince: "", dead: false });
    else if (state === "unknown") out.push(l);
    else {
      const failingSince = l.failingSince || today;
      out.push({ ...l, failingSince, dead: l.dead || failingSince < today });
    }
  }
  return out;
}

async function main() {
  const config = JSON.parse(readFileSync(join(ROOT, "data/config.json"), "utf8"));
  const ids = new Set(JSON.parse(readFileSync(join(ROOT, "data/catalog.json"), "utf8")).items.map((m) => m.id));
  let previous = null;
  try {
    previous = JSON.parse(readFileSync(FILE, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e; // the first run has no file; a broken one must not be replaced
  }
  const repo = repository(config);
  let issues;
  try {
    issues = await searchIssues(repo, { token: process.env.GITHUB_TOKEN || "", labels: ["social", "link-removal"] });
  } catch (e) {
    console.error(`Could not read the issues of ${repo}: ${e.message}. The links did not change.`);
    process.exit(1);
  }
  const out = buildSocial(issues, (id) => ids.has(id), previous);
  if (process.argv.includes("--check-links")) out.links = await checkLinks(out.links);
  writeFileSync(FILE, JSON.stringify(out, null, 1) + "\n");
  const hidden = out.links.filter((l) => l.dead);
  console.log(`Social links: ${out.links.length} approved in ${repo}, ${hidden.length} hidden because the page is gone.`);
  for (const l of hidden) console.log(`- #${l.number} ${l.url} (since ${l.failingSince})`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
