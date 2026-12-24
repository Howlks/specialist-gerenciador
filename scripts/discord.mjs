#!/usr/bin/env node
// Tells the Discord channel about an approved pack or profile, a new version or a new newsletter, through a webhook
// (docs/specs/operations/discord-notifications.md). Nothing is read from Discord.
// Without the secret SA_DISCORD_WEBHOOK it says so and stops. It always ends with 0: a notice that did not go out never
// fails the workflow, and the address of the webhook never reaches the log.
// Usage: SA_DISCORD_WEBHOOK=... node scripts/discord.mjs showcase <git ref before>   (compares data/community.json)
//                               node scripts/discord.mjs release <tag>
//                               node scripts/discord.mjs newsletter <feed before> <feed now>
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WEBHOOK = /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w-]+$/;
const ISSUE = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+$/;
const LOGIN = /^[A-Za-z0-9-]{1,39}$/;
/** The most entries one message lists; the rest become a number. Keeps the text under Discord's 2,000 characters. */
export const MAX_LINES = 8;

const siteUrl = (site) => String(site || "").replace(/\/+$/, "");
const list = (x) => (Array.isArray(x) ? x : []);
const more = (n) => (n > MAX_LINES ? [`+${n - MAX_LINES}`] : []);

/** The packs and profiles of `now` whose issue is not in `before`; the title of the issue never goes in (R2, R5, R7). */
export function showcaseMessage(before, now, site) {
  const fresh = (key) => {
    const known = new Set(list(before?.[key]).map((x) => x.number));
    return list(now?.[key]).filter((x) => !known.has(x.number) && ISSUE.test(x.url) && LOGIN.test(x.author?.login || ""));
  };
  const lines = [
    ...fresh("packs").map((p) => `Pack · ${p.author.login} · <${p.url}>`),
    ...fresh("profiles").map((p) => `Profile · Perfil · ${p.author.login} · <${p.url}>`),
  ];
  if (!lines.length) return "";
  return ["**New in the community showcase · Novidade na vitrine da comunidade**", ...lines.slice(0, MAX_LINES), ...more(lines.length), ...(siteUrl(site) ? [`${siteUrl(site)}/community`] : [])].join("\n");
}

/** The version number and the link of its Release (R3). */
export function releaseMessage(tag, repo) {
  if (!/^v\d+\.\d+\.\d+$/.test(tag || "") || !/^[\w.-]+\/[\w.-]+$/.test(repo || "")) return "";
  return `**Specialist Agent ${tag.slice(1)}** is out · já saiu\nhttps://github.com/${repo}/releases/tag/${tag}`;
}

const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
/** The issues of /newsletter.xml, as features/files/newsletter-feed.ts writes it; null when the text is not the feed. */
export function feedIssues(xml) {
  if (!/<rss\b/.test(xml || "")) return null;
  return [...xml.matchAll(/<item>\s*<title>([^<]*)<\/title>\s*<link>([^<]*)<\/link>\s*<guid[^>]*>([^<]*)<\/guid>/g)].map((m) => ({ title: unescape(m[1]), link: unescape(m[2]), id: m[3] }));
}

/** The newsletters in the site's feed now and not in the one before; without a feed before, nothing is new (R4, R7). */
export function newsletterMessage(before, now) {
  const old = feedIssues(before);
  if (!old) return "";
  const known = new Set(old.map((i) => i.id));
  const fresh = (feedIssues(now) ?? []).filter((i) => !known.has(i.id) && /^https:\/\/\S+$/.test(i.link));
  if (!fresh.length) return "";
  return ["**New newsletter · Newsletter nova**", ...fresh.slice(0, MAX_LINES).map((i) => `${i.title.slice(0, 120)}\n${i.link}`), ...more(fresh.length)].join("\n");
}

/** Sends the text. Returns what to print: never throws, never repeats the address or the error's own text (R1, R6, R8). */
export async function send(content, { webhook = "", f = globalThis.fetch } = {}) {
  if (!webhook) return "Discord is off: SA_DISCORD_WEBHOOK is not set.";
  if (!content) return "Nothing new to tell Discord.";
  if (!WEBHOOK.test(webhook)) return "::warning::SA_DISCORD_WEBHOOK is not the address of a Discord webhook.";
  try {
    const r = await f(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    return r.ok ? "Discord was told." : `::warning::Discord answered ${Number(r.status) || "an error"}. The notice did not go out.`;
  } catch {
    return "::warning::Discord could not be reached. The notice did not go out.";
  }
}

const read = (path) => (path && existsSync(path) ? readFileSync(path, "utf8") : "");

function message([kind, a, b]) {
  if (kind === "release") return releaseMessage(a, process.env.GITHUB_REPOSITORY);
  if (kind === "newsletter") return newsletterMessage(read(a), read(b));
  if (kind !== "showcase") return "";
  const before = JSON.parse(execFileSync("git", ["show", `${a}:data/community.json`], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
  const site = JSON.parse(read(join(ROOT, "data/config.json"))).brand?.url;
  return showcaseMessage(before, JSON.parse(read(join(ROOT, "data/community.json"))), site);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  let content = "";
  try {
    content = message(process.argv.slice(2));
  } catch {
    console.log("::warning::The Discord notice could not be written.");
  }
  console.log(await send(content, { webhook: process.env.SA_DISCORD_WEBHOOK }));
}
