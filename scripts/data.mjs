#!/usr/bin/env node
// Data-only build: checks the catalog, the courses and the config and builds in catalog/ the public files
// that the site publishes and that the CLI and the app use. The site itself is built afterwards, by Next (npm run build).
// Usage: node scripts/data.mjs   (without internet, the CLI counts as "ainda não publicado no npm"; with SA_PUBLISH=1, which
// only "Publish site" sets, an answer the site needs and does not get stops the build)
//   catalog/catalog.json  catalog with stats and security seal
//   catalog/app.json      app feed for the computer (only public data), with the sha256 of catalog/catalog.json
//   catalog/courses.json   public courses (titles and preview videos)
//   catalog/npm.json      version 3 or newer of specialist-agent published on npm, or empty
//   catalog/repo.json     the product repository on GitHub with its stars, forks, contributors and releases (null or empty without internet),
//                         and its Discussions categories (null without GITHUB_TOKEN)
//   catalog/community.json  the approved community packs and profiles the site shows, with generatedAt (published as /community.json)
//   catalog/newsletter.json  the published newsletters of data/newsletter/, newest first, the body as blocks
//   catalog/tips.json     the approved community tips of data/tips.json, with generatedAt (published as /tips.json)
//   catalog/numbers.json  the weekly public numbers of data/numbers.json (published as /numbers.json)
//   .claude-plugin/marketplace.json  the Claude Code marketplace: the house plugin and the offerable catalog plugins
//                         (site/install-with-ai.md R9), from the public catalog and with no network
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { affiliateProblems } from "../packages/core/src/affiliates.ts";
import { validateCatalog as validateCoreCatalog } from "../packages/core/src/catalog.ts";
import { GITHUB_LOGIN, buildCommunityFeed, readCommunityPacks } from "../packages/core/src/community.ts";
import { checkTips } from "../packages/core/src/community-tips.ts";
import { PRODUCT_REPO } from "../packages/core/src/github-repo.ts";
import { readCommunityProfiles } from "../packages/core/src/profile-showcase.ts";
import { catalogChannels, creatorCourseProblems } from "../packages/core/src/creator-courses.ts";
import { categoryNameById, matchDiscussionSlugs } from "../packages/core/src/discussions.ts";
import { newsletterIssues } from "../packages/core/src/newsletter.ts";
import { marketplaceText } from "../packages/core/src/web-install.ts";
import { buildPublicCatalog } from "./public-catalog.mjs";
import { checkCoursesConfig, checkSalesConfig, buildPublicCourses, validateCourses } from "./courses.mjs";
import { readCovers } from "./covers.mjs";
import { evaluationProblems } from "./evaluations.mjs";
import { repository } from "./community.mjs";
import { buildAppFeed, githubOf } from "./feed-app.mjs";
import { checkProfiles } from "./profiles.mjs";
import { missingParts, publicFetch } from "./public-fetch.mjs";
import { validateCatalog } from "./validate.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const writeIn = (folder, p, text) => {
  mkdirSync(dirname(join(folder, p)), { recursive: true });
  writeFileSync(join(folder, p), text);
};
/** The text the site routes serve for a public file (`apps/web/src/app/catalog.json/route.ts`): the catalog hash is of it. */
const jsonText = (value) => JSON.stringify(value, null, 1) + "\n";

/** Published CLI version on npm, only if it is 3 or newer. Offline or error: "". */
export async function npmVersion(f = globalThis.fetch, ms = 5000) {
  try {
    const r = await f("https://registry.npmjs.org/specialist-agent/latest", { signal: AbortSignal.timeout(ms), headers: { accept: "application/json" } });
    if (!r.ok) return "";
    const version = String((await r.json())?.version || "");
    return Number(version.split(".")[0]) >= 3 ? version : "";
  } catch {
    return "";
  }
}

/** The product's own repository (from the core): the site shows its stars and forks (docs/specs/site/github-stars.md). */
export { PRODUCT_REPO };

/** Stars and forks of the product repository, from the public GitHub API. Offline or error: null. */
export async function repoStats(f = globalThis.fetch, ms = 5000, repo = PRODUCT_REPO) {
  const none = { repo, stars: null, forks: null };
  try {
    const r = await f(`https://api.github.com/repos/${repo}`, { signal: AbortSignal.timeout(ms), headers: { accept: "application/vnd.github+json" } });
    if (!r.ok) return none;
    const j = await r.json();
    const n = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
    return { repo, stars: n(j?.stargazers_count), forks: n(j?.forks_count) };
  } catch {
    return none;
  }
}

/** How many releases of the product the news page gets (site/news.md R3). */
export const RELEASES = 30;

/**
 * The newest releases of the product (version 3 or newer, no draft or pre-release), from the public GitHub API:
 * `{ version, date, url }`, newest first. What each one brought is curation's text, in data/release-notes.json. Offline or error: an empty list (site/news.md R3).
 */
export async function releaseList(f = globalThis.fetch, ms = 5000, repo = PRODUCT_REPO) {
  try {
    const r = await f(`https://api.github.com/repos/${repo}/releases?per_page=${RELEASES}`, { signal: AbortSignal.timeout(ms), headers: { accept: "application/vnd.github+json" } });
    if (!r.ok) return [];
    const list = await r.json();
    if (!Array.isArray(list)) return [];
    return list
      .filter((x) => x && !x.draft && !x.prerelease && /^v?\d+\.\d+\.\d+$/.test(String(x.tag_name)) && Number(String(x.tag_name).replace(/^v/, "").split(".")[0]) >= 3)
      .filter((x) => /^\d{4}-\d{2}-\d{2}T/.test(String(x.published_at)) && /^https:\/\/github\.com\//.test(String(x.html_url)))
      .map((x) => ({ version: String(x.tag_name).replace(/^v/, ""), date: String(x.published_at).slice(0, 10), url: String(x.html_url) }))
      .slice(0, RELEASES);
  } catch {
    return [];
  }
}

const AVATAR = /^https:\/\/avatars\.githubusercontent\.com\//;

/**
 * The people of the community page (docs/specs/site/community-hub.md R8): the code authors from the contributors API, in
 * its order, without bot accounts, then the authors of the approved packs, profiles and tips who are not there yet.
 * Only what was really approved gives a mark: nothing is counted or guessed.
 */
export function mergeContributors(code, packs = [], profiles = [], tips = []) {
  const out = new Map();
  const add = (login, avatar, role) => {
    if (typeof login !== "string" || !GITHUB_LOGIN.test(login)) return;
    const key = login.toLowerCase();
    const known = out.get(key);
    if (known) {
      if (!known.roles.includes(role)) known.roles.push(role);
      if (!known.avatar && typeof avatar === "string" && AVATAR.test(avatar)) known.avatar = avatar;
      return;
    }
    out.set(key, { login, avatar: typeof avatar === "string" && AVATAR.test(avatar) ? avatar : "", roles: [role] });
  };
  for (const c of code) {
    if (!c || typeof c !== "object" || c.type === "Bot" || /\[bot\]$/i.test(String(c.login ?? ""))) continue;
    add(c.login, c.avatar_url, "code");
  }
  for (const p of packs) add(p?.author?.login, p?.author?.avatar, "pack");
  for (const p of profiles) add(p?.author?.login, p?.author?.avatar, "profile");
  for (const t of tips) add(t?.author, "", "tip");
  return [...out.values()].slice(0, 100);
}

/**
 * The community packs the showcase shows (the core rule, readCommunityPacks, that the site and /community.json use):
 * a title, a github.com address and at least one item still in the catalog. Only their authors get the "pack" mark.
 */
export function shownPacks(packs, itemIds) {
  return readCommunityPacks({ packs }, (id) => itemIds.has(id));
}

/**
 * The public tips file (operations/community-tips.md R11): `{ version: 1, generatedAt, enabled, repository, tips }`.
 * `enabled` is `community.tips === true`; off, the list is empty. A tip about an item the catalog no longer has is cut
 * without an error (the core check, the same the screens apply). A data/tips.json without `version: 1` and a `tips`
 * list stops the build; a missing one (null) means no tips.
 */
export function publicTips(raw, config, itemIds, now = new Date()) {
  if (raw !== null && raw !== undefined && (!raw || typeof raw !== "object" || raw.version !== 1 || !Array.isArray(raw.tips))) {
    throw new Error("data/tips.json: needs version 1 and a tips list");
  }
  const enabled = config?.community?.tips === true;
  return { version: 1, generatedAt: now.toISOString(), enabled, repository: repository(config), tips: enabled && raw ? checkTips(raw.tips, (id) => itemIds.has(id)) : [] };
}

/**
 * The contributors list from the public GitHub API, plus the authors of the packs the showcase shows
 * (itemIds: the ids of the catalog items) and of the approved `profiles` and `tips` the site shows. Any error: null.
 */
export async function contributorList(f = globalThis.fetch, ms = 5000, repo = PRODUCT_REPO, community = {}, itemIds = new Set(), { profiles = [], tips = [] } = {}) {
  try {
    const r = await f(`https://api.github.com/repos/${repo}/contributors?per_page=100`, { signal: AbortSignal.timeout(ms), headers: { accept: "application/vnd.github+json" } });
    if (!r.ok) return null;
    const list = await r.json();
    if (!Array.isArray(list)) return null;
    return mergeContributors(list, shownPacks(community?.packs, itemIds), profiles, tips);
  } catch {
    return null;
  }
}

/**
 * The Discussions categories of the repository (community-hub.md R6, R14): with a token (the publish workflow passes
 * GITHUB_TOKEN with discussions: read), the GraphQL API gives each category's id, name and slug; each community page
 * link is matched by its names, new English or old Portuguese, and the giscus category name is read by its id, so both
 * follow a category the owner renames. No token or any error: null, and the site uses the new English slugs and the
 * giscus name of the config.
 */
export async function discussionInfo(f = globalThis.fetch, ms = 5000, repo = PRODUCT_REPO, token = "", giscusCategoryId = "") {
  if (!token) return null;
  try {
    const [owner, name] = String(repo).split("/");
    const query = "query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { discussionCategories(first: 50) { nodes { id name slug } } } }";
    const r = await f("https://api.github.com/graphql", {
      method: "POST",
      signal: AbortSignal.timeout(ms),
      headers: { accept: "application/vnd.github+json", "content-type": "application/json", "user-agent": "specialist-agent-data", authorization: `Bearer ${token}` },
      body: JSON.stringify({ query, variables: { owner, name } }),
    });
    if (!r.ok) return null;
    const json = await r.json();
    const nodes = json?.data?.repository?.discussionCategories?.nodes;
    if (json?.errors?.length || !Array.isArray(nodes) || !nodes.length) return null;
    return { slugs: matchDiscussionSlugs(nodes), giscusCategory: categoryNameById(nodes, giscusCategoryId) };
  } catch {
    return null;
  }
}

/**
 * The Pix key goes as is into the BR Code (apps/web/src/features/support/pix.ts), so a typo would make a code that pays
 * no one: it must be a CPF (11 digits), a CNPJ (14 digits), an e-mail, a +55 phone or a random key (UUID), up to 77
 * characters. CPF and CNPJ go with digits only.
 */
export function checkSupportConfig(funding) {
  const pix = funding && typeof funding === "object" && funding.pix && typeof funding.pix === "object" ? funding.pix : {};
  const key = typeof pix.key === "string" ? pix.key.trim() : "";
  if (!key) return [];
  const ok =
    key.length <= 77 &&
    (/^\d{11}$/.test(key) ||
      /^\d{14}$/.test(key) ||
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(key) ||
      /^\+55\d{10,11}$/.test(key) ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key));
  if (ok) return [];
  const digits = key.replace(/[.\-/\s]/g, "");
  if (/^\d{11}$|^\d{14}$/.test(digits))
    return [`funding.pix.key: write the ${digits.length === 11 ? "CPF" : "CNPJ"} with digits only, without dots, dash or slash ("${digits}").`];
  return ["funding.pix.key: not a Pix key. Use a CPF or CNPJ (digits only), an e-mail, a phone as +55 with the area code, or a random key (UUID)."];
}

/** The ids of the catalog's packs, which a course may cite in `packs` (site/pack-page.md R5). */
const packIdsOf = (catalog) => (Array.isArray(catalog?.packs) ? catalog.packs.map((p) => p && p.id).filter((id) => typeof id === "string") : []);

/** The ids data/affiliates.json may cite (site/recommended.md R2). */
const citable = (catalog) => ({ items: new Set(catalog.items.map((m) => m.id)), packs: new Set(catalog.packs.map((p) => p.id)), categories: new Set(Object.keys(catalog.categories)) });

const problems = (errors) => new Error(`${errors.length} problema(s):\n- ` + errors.join("\n- "));

/**
 * Says whether an address is the page of an item or pack of this site that the catalog no longer has: the newsletter
 * keeps the text of such a link and drops its address (weekly-newsletter R11). Both addresses are read as URLs, so the
 * host in another letter case, a `:443`, a query, a `#part`, a closing slash and `.html` are the same page, and a host
 * that only starts like the site's is another site. Any other address is not gone, and none is when the site has no
 * address that reads as a URL.
 */
export function gonePage(site, catalog) {
  let base;
  try {
    base = new URL(String(site ?? ""));
  } catch {
    return () => false;
  }
  const root = base.pathname.replace(/\/+$/, "");
  const ids = { items: new Set(catalog.items.map((m) => m.id)), packs: new Set(catalog.packs.map((p) => p.id)) };
  return (href) => {
    let url;
    try {
      url = new URL(href);
    } catch {
      return false;
    }
    if (url.origin !== base.origin || !url.pathname.startsWith(`${root}/`)) return false;
    const page = /^(items|packs)\/([^/]+?)(?:\.html)?\/?$/.exec(url.pathname.slice(root.length + 1));
    if (!page) return false;
    try {
      return !ids[page[1]].has(decodeURIComponent(page[2]));
    } catch {
      // An id with a broken `%` is the id of no page.
      return true;
    }
  };
}

/**
 * Checks everything and returns the public files. Throws an error with the list of problems.
 * The public catalog also goes through the core validation, the one the terminal, the manager and the connector
 * apply to a downloaded catalog, so the build never publishes a catalog they would refuse.
 */
export function generateData({ catalog, stats, config, courses = { version: 1, courses: [] }, profiles, creatorCourses, affiliates, evaluations, covers, newsletters = [], now = new Date() }) {
  const errors = [...validateCatalog({ catalog, stats, covers, today: now }), ...evaluationProblems(evaluations, catalog?.items), ...validateCourses(courses, packIdsOf(catalog)),...checkCoursesConfig(config.courses), ...checkSupportConfig(config.funding), ...checkPixFields(config.funding), ...checkSalesConfig(config, courses)];
  if (errors.length) throw problems(errors);
  const publicCatalog = buildPublicCatalog({ catalog, stats, config, covers, evaluations });
  const coreErrors = validateCoreCatalog(publicCatalog).map((e) => `catálogo público (validação do core): ${e}`);
  if (coreErrors.length) throw problems(coreErrors);
  // The curated profiles of /profiles go only with items the public catalog has (profile-showcase R2).
  const profileErrors = checkProfiles(profiles, publicCatalog);
  if (profileErrors.length) throw problems(profileErrors);
  // The creators' courses go only with a channel of the public catalog's videos (site/creator-courses.md R2).
  const courseErrors = creatorCourses === undefined ? [] : creatorCourseProblems(creatorCourses, catalogChannels(publicCatalog.items)).map((e) => `creator-courses: ${e}`);
  if (courseErrors.length) throw problems(courseErrors);
  // The recommended products and their affiliate programs, against the public catalog (site/recommended.md R2).
  const affiliateErrors = affiliates === undefined ? [] : affiliateProblems(affiliates, citable(publicCatalog)).map((e) => `affiliates: ${e}`);
  if (affiliateErrors.length) throw problems(affiliateErrors);
  // The published newsletters, as the blocks the site shows (weekly-newsletter R9 to R11).
  const newsletter = newsletterIssues(newsletters, gonePage(publicCatalog.site, publicCatalog));
  if (newsletter.problems.length) throw problems(newsletter.problems.map((p) => `data/newsletter/${p}`));
  // The feed carries the sha256 of the catalog text, which the terminal and the agent check a download against (R7).
  const sha256 = createHash("sha256").update(jsonText(publicCatalog), "utf8").digest("hex");
  return {
    catalog: publicCatalog,
    newsletter: { issues: newsletter.issues },
    app: { ...buildAppFeed({ config, programs: affiliates, now }), catalog: { sha256 } },
    courses: buildPublicCourses(courses),
    marketplace: marketplaceText(publicCatalog),
  };
}

/**
 * Reads a JSON file under root; a file with invalid JSON is named in the error. With `optional`, a file that does not
 * exist gives undefined (read once, with no check before it).
 */
function readJson(p, root, { optional = false } = {}) {
  let text;
  try {
    text = readFileSync(join(root, p), "utf8");
  } catch (e) {
    if (optional && e.code === "ENOENT") return undefined;
    throw e;
  }
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`${p}: JSON inválido (${e.message})`);
  }
}

/**
 * The `.md` files of data/newsletter as `{ name, text }`, in name order, with the extension in any letter case so
 * that the build stops on `.MD` by its name; none when the folder is not there. Anything else that cannot be read
 * stops the build with its name: the folder when it is a file, an entry named `.md` that is not a file, a file that
 * does not open.
 */
function readNewsletterFiles(folder) {
  let entries;
  try {
    entries = readdirSync(folder, { withFileTypes: true });
  } catch (e) {
    if (e.code === "ENOENT") return [];
    throw new Error(`data/newsletter: cannot be read (${e.code || e.message})`);
  }
  return entries
    .filter((entry) => /\.md$/i.test(entry.name))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .map((entry) => {
      if (!entry.isFile()) throw new Error(`data/newsletter/${entry.name}: not a file`);
      try {
        return { name: entry.name, text: readFileSync(join(folder, entry.name), "utf8") };
      } catch (e) {
        throw new Error(`data/newsletter/${entry.name}: cannot be read (${e.code || e.message})`);
      }
    });
}

/**
 * The inputs of the data build in root/data (data/courses.json, data/profiles.json, data/creator-courses.json, data/affiliates.json and data/evaluations.json are optional), the cover files of
 * root/apps/web/public/covers and the newsletter files of root/data/newsletter. Throws naming the file it cannot read.
 */
export function readInputs(root = ROOT) {
  return {
    catalog: readJson("data/catalog.json", root),
    stats: readJson("data/stats.json", root),
    config: readJson("data/config.json", root),
    courses: readJson("data/courses.json", root, { optional: true }),
    profiles: readJson("data/profiles.json", root, { optional: true }),
    creatorCourses: readJson("data/creator-courses.json", root, { optional: true }),
    affiliates: readJson("data/affiliates.json", root, { optional: true }),
    evaluations: readJson("data/evaluations.json", root, { optional: true }),
    covers: readCovers(join(root, "apps", "web", "public", "covers")),
    newsletters: readNewsletterFiles(join(root, "data", "newsletter")),
  };
}

/** The waits between the tries of the publish; any other build asks once, so it is as fast as before without internet. */
const PUBLISH_WAITS = [2000, 5000, 15000];

/** `out` is the folder the files are written in and `exit` ends the run: the tests give their own. */
export async function main({ env = process.env, fetch = globalThis.fetch, wait, out = ROOT, exit = process.exit } = {}) {
  let output;
  try {
    output = generateData(readInputs());
  } catch (e) {
    console.error(`Dados parados: ${e.message}`);
    process.exit(1);
  }
  // A broken data/community.json stops the data step like the other inputs (the showcase would not build either).
  let community = {};
  let tips;
  let numbers;
  const itemIds = new Set(output.catalog.items.map((m) => m.id));
  try {
    const shown = readJson("data/community.json", ROOT, { optional: true });
    if (shown !== undefined) community = shown;
    // The tips: a broken data/tips.json stops the build too (community-tips R11).
    tips = publicTips(readJson("data/tips.json", ROOT, { optional: true }) ?? null, readJson("data/config.json", ROOT), itemIds);
    // The weekly numbers go out as they are saved (numbers-dashboard R9): only public counts, no person.
    numbers = readJson("data/numbers.json", ROOT, { optional: true }) ?? { version: 1, weeks: [] };
  } catch (e) {
    console.error(`Dados parados: ${e.message}`);
    process.exit(1);
  }
  // The feed carries each profile's code, not the decoded profile: a reader decodes it (profile-showcase R5).
  const profiles = readCommunityProfiles(community, output.catalog).map(({ profile: _profile, ...entry }) => entry);
  // Only GITHUB_TOKEN (the publish workflow's), never another token of the machine: without it the site uses the defaults.
  const publishing = env.SA_PUBLISH === "1";
  const token = (env.GITHUB_TOKEN || "").trim();
  const warn = (text) => console.warn(`${publishing ? "::warning::" : ""}public data: ${text}`);
  const net = publicFetch({ fetch, token, warn, wait, ...(publishing ? { waits: PUBLISH_WAITS, ms: 15000 } : {}) });
  const giscusId = String(readJson("data/config.json", ROOT)?.community?.giscus?.categoryId ?? "");
  const [version, repo, contributors, discussions, releases] = await Promise.all([
    npmVersion(net.fetch),
    repoStats(net.fetch),
    contributorList(net.fetch, 5000, PRODUCT_REPO, community, itemIds, { profiles, tips: tips.tips }),
    discussionInfo(net.fetch, 5000, PRODUCT_REPO, token, giscusId),
    releaseList(net.fetch),
  ]);
  // The live site has these parts: better to keep it than to publish one without them (data-pipeline R23a).
  const missing = publishing ? missingParts({ releases, contributors, version }, net.failed) : [];
  if (missing.length) {
    console.error(`::error::The site was not published, and the one online stays as it is. Without an answer: ${missing.map(([what, why]) => `${what} (${why})`).join("; ")}. Run the workflow again later.`);
    return exit(1);
  }
  const write = (p, value) => writeIn(out, p, jsonText(value));
  write("catalog/catalog.json", output.catalog);
  write("catalog/app.json", { ...output.app, ...githubOf(repo) });
  write("catalog/courses.json", output.courses);
  write("catalog/npm.json", { package: "specialist-agent", version });
  write("catalog/repo.json", { ...repo, contributors, discussions, releases });
  const communityFeed = buildCommunityFeed(community, (id) => itemIds.has(id));
  write("catalog/community.json", { ...communityFeed, profiles });
  write("catalog/newsletter.json", output.newsletter);
  write("catalog/tips.json", tips);
  write("catalog/numbers.json", numbers);
  writeIn(out, ".claude-plugin/marketplace.json", output.marketplace);
  console.log(
    `Dados gerados em catalog/: ${output.catalog.items.length} projetos, ${output.catalog.packs.length} packs, ` +
      `${output.courses.courses.length} cursos, ${communityFeed.packs.length} packs e ${profiles.length} perfis da comunidade, ${tips.tips.length} dicas, ${output.newsletter.issues.length} newsletters; CLI no npm: ${version ||"ainda não publicado (versão 3)"}; GitHub: ${repo.stars ?? "sem número"} estrelas.`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();

/**
 * The Pix standard (BR Code) holds up to 25 characters for the name and 15 for the city, counted after the same cleaning
 * as apps/web/src/features/support/pix.ts. A longer value would be cut in the middle of a word without warning, so the
 * build stops and asks for an abbreviation (support R6).
 */
export function checkPixFields(funding) {
  const pix = funding && typeof funding === "object" && funding.pix && typeof funding.pix === "object" ? funding.pix : {};
  const clean = (v) => (typeof v === "string" ? v : "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 .-]/g, "").trim();
  const errors = [];
  for (const [field, max, hint] of [["name", 25, 'abbreviate a middle name, as in "Herbert V Cotta Julio"'], ["city", 15, "abbreviate it"]]) {
    const value = clean(pix[field]);
    if (value.length > max) errors.push(`funding.pix.${field}: the Pix standard holds ${max} characters and "${value}" has ${value.length}; ${hint}.`);
  }
  return errors;
}