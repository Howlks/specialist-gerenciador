#!/usr/bin/env node
// Community tips: reads the open issues with the labels "tip" and "approved" (or its earlier name "aprovado") and writes
// data/tips.json with only what the screens need (item, text, login, link and date), checked against the catalog.
// Same moderation as the showcase (scripts/community.mjs): a tip edited after the last approval, by someone other than
// the approver, stays out until curation approves it again. docs/specs/operations/community-tips.md
// Usage: GITHUB_TOKEN=... node scripts/tips.mjs   (the edit history only comes through the GraphQL API, which needs a token)
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkTips, cleanTipText, parseAbout } from "../packages/core/src/community-tips.ts";
import { needsReview, repository, searchIssues } from "./community.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** The form's field labels (.github/ISSUE_TEMPLATE/tip.yml): GitHub writes each as a "### <label>" heading in the body. */
export const ABOUT_HEADING = "About · Sobre";
export const TIP_HEADING = "The tip · A dica";

/** The text under "### <heading>" in an issue body, up to the next "### " heading; empty when the heading is missing. */
export function bodySection(body, heading) {
  const lines = String(body || "").replace(/\r\n?/g, "\n").split("\n");
  const start = lines.findIndex((l) => l.trim() === `### ${heading}`);
  if (start < 0) return "";
  const out = [];
  for (const line of lines.slice(start + 1)) {
    if (/^###\s/.test(line)) break;
    out.push(line);
  }
  return out.join("\n").trim();
}

const labelsOf = (i) => (Array.isArray(i?.rotulos) ? i.rotulos : []).map((l) => String(l).toLowerCase());

/**
 * The tips that may go out: issues with "tip" and without "pack" or "profile", not a pull request, approved and not
 * edited after it, about an item of the catalog, with a clean text and a GitHub login. Newest first, at most 5 per item.
 */
export function buildTips(issues, itemExists) {
  const tips = [];
  for (const i of Array.isArray(issues) ? issues : []) {
    const labels = labelsOf(i);
    if (!i || i.pull_request || !labels.includes("tip") || labels.includes("pack") || labels.includes("profile") || needsReview(i)) continue;
    const firstLine = bodySection(i.body, ABOUT_HEADING).split("\n").map((l) => l.trim()).find(Boolean);
    const about = parseAbout(firstLine);
    const text = cleanTipText(bodySection(i.body, TIP_HEADING));
    if (!about || !text) continue;
    tips.push({
      number: Number(i.number) || 0,
      about,
      text,
      author: String(i.user?.login || ""),
      url: String(i.html_url || ""),
      createdAt: /^\d{4}-\d{2}-\d{2}/.test(String(i.created_at || "")) ? i.created_at.slice(0, 10) : "",
    });
  }
  // The core check drops what a screen would drop (a bad login or link, an unknown item) and keeps the 5 newest per item.
  return { version: 1, tips: checkTips(tips, itemExists) };
}

async function main() {
  const config = JSON.parse(readFileSync(join(ROOT, "data/config.json"), "utf8"));
  const ids = new Set(JSON.parse(readFileSync(join(ROOT, "data/catalogo.json"), "utf8")).itens.map((m) => m.id));
  const repo = repository(config);
  let issues;
  try {
    issues = await searchIssues(repo, { token: process.env.GITHUB_TOKEN || "", labels: ["tip"] });
  } catch (e) {
    console.error(`Could not read the issues of ${repo}: ${e.message}. The tips did not change.`);
    process.exit(1);
  }
  const out = buildTips(issues, (id) => ids.has(id));
  writeFileSync(join(ROOT, "data/tips.json"), JSON.stringify(out, null, 1) + "\n");
  console.log(`Community tips: ${out.tips.length} approved tip(s) in ${repo}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
