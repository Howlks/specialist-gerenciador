#!/usr/bin/env node
// What the robots write on GitHub, in one place: the issue labels and the robot issues found by their title.
// And the small REST client they share, with what the pull request policy reads.
// Labels have English names; the earlier Portuguese name is renamed in place when only it exists, so the label keeps its
// issues. Everything that reads a label or a robot title accepts the old and the new one, so earlier issues still count.
// docs/specs/operations/github-surfaces.md
//
// Usage (the Actions run it with GITHUB_TOKEN and GITHUB_REPOSITORY):
//   node scripts/github.mjs labels <name...>                  creates, updates or renames the labels (--all: every label)
//   node scripts/github.mjs weekly-list <review|candidates|newsletter> <body-file>
//                                                             closes the earlier open lists and opens this week's
//   node scripts/github.mjs standing-issue videos <body-file> prints the number of the open standing issue (opens it if missing)
//   node scripts/github.mjs back-to-review <issue> [tip|profile|social]
//                                                             an approved pack (tip, profile, link) edited by someone else goes back to review
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const DEFAULT_REPO = "Howlks/specialist-gerenciador";
/** GitHub refuses a label description over 100 characters. */
export const MAX_DESCRIPTION = 100;
/** A list is read 100 items at a time, 30 pages at most. */
const PER_PAGE = 100;
const MAX_PAGES = 30;

/** Every label a robot or a form uses: English name, color, "English · Português" description and the earlier names. */
export const LABELS = {
  pack: { color: "1F6FEB", description: "Pack sent to the showcase · Pack enviado para a vitrine", old: [] },
  // A context profile (profile-showcase R3): the showcase robot reads it once it is approved.
  profile: { color: "0969DA", description: "Profile sent to the showcase · Perfil enviado para a vitrine", old: [] },
  approved: { color: "2DA44E", description: "Shows on the site: showcase or tips · Aparece no site: vitrine ou dicas", old: ["aprovado"] },
  "in-review": { color: "FBCA04", description: "Pack or tip under curation review · Pack ou dica em análise pela curadoria", old: ["em-analise"] },
  // A tip about a catalog item (community-tips R1): the tips robot reads it once it is approved.
  tip: { color: "C2E0C6", description: "Tip about a catalog item · Dica sobre um item do catálogo", old: [] },
  // A video or post about an item, and the request to take one out (social-links R1, R9).
  social: { color: "FAD8C7", description: "Video or post about a catalog item · Vídeo ou post sobre um item do catálogo", old: [] },
  "link-removal": { color: "D93F0B", description: "Request to take a link off an item page · Pedido para tirar um link da página do item", old: [] },
  curation: { color: "FFB25E", description: "Projects to evaluate · Projetos para avaliar", old: ["curadoria"] },
  claim: { color: "8250DF", description: "Author claim on a catalog item · Pedido de autoria de um item do catálogo", old: [] },
  report: { color: "D93F0B", description: "Problem report on a catalog item or pack · Aviso de problema num item ou pack do catálogo", old: [] },
  course: { color: "BFD4F2", description: "A creator asks to show a course · Um criador pede para mostrar um curso", old: [] },
  // A product for /recommended (site/recommended.md R11): a person reads it, no robot does.
  product: { color: "BFDADC", description: "Product proposed for the Recommended page · Produto proposto para a página Recomendados", old: [] },
  videos: { color: "C5DEF5", description: "Video suggestions for curation · Sugestões de vídeos para a curadoria", old: [] },
  // Read by the pull request policy (scripts/pr-policy.mjs): it lets a second open pull request of the same person through.
  urgent: { color: "D93F0B", description: "Cannot wait for the open pull request · Não pode esperar o pull request aberto", old: [] },
  // Put by the robot watch (scripts/robot-watch.mjs) on the issue of a workflow that is failing.
  robot: { color: "B60205", description: "A robot of the repository is failing · Um robô do repositório está falhando", old: [] },
  // Put by the weekly health report (scripts/health.mjs) on the one issue it keeps.
  health: { color: "0E8A16", description: "Weekly health of the repository · Saúde semanal do repositório", old: [] },
};

const lower = (s) => String(s ?? "").toLowerCase();

/** The label and its earlier names: whatever reads a label accepts all of them. */
export const labelNames = (name) => [name, ...(LABELS[name]?.old ?? [])];

/** Whether a label list (names or { name } objects) has the label under its new or an earlier name. Case ignored, as GitHub does. */
export function hasLabel(labels, name) {
  const want = new Set(labelNames(name).map(lower));
  return (Array.isArray(labels) ? labels : []).some((l) => want.has(lower(typeof l === "string" ? l : l?.name)));
}

/**
 * The robot issues. `dated`: the title ends with " (YYYY-MM-DD)" and a new one replaces the earlier open ones every week;
 * otherwise it is one standing issue. `old` are the titles used before (the dated ones with a "(dd/mm/yyyy)" date).
 */
export const BOT_ISSUES = {
  review: { title: "Catalog review · Revisar no catálogo", old: ["Revisar no catálogo"], label: "curation", dated: true },
  candidates: { title: "Weekly candidates · Candidatos da semana", old: ["Candidatos da semana"], label: "curation", dated: true },
  // The notice of a newsletter draft (weekly-newsletter R13): a new one replaces the earlier open ones.
  newsletter: { title: "Newsletter draft · Rascunho da newsletter", old: [], label: "curation", dated: true },
  videos: { title: "Video suggestions · Sugestões de vídeos", old: ["Sugestões de vídeos"], label: "videos", dated: false },
};

/** Whether an issue title is a robot issue of that kind, with the new or an earlier title. */
export function isBotIssue(kind, title) {
  const spec = BOT_ISSUES[kind];
  if (!spec) return false;
  const t = String(title ?? "").trim();
  return [spec.title, ...spec.old].some((p) => (spec.dated ? t === p || t.startsWith(`${p} (`) : t === p));
}

/** The title of this week's list: the new title and the date as YYYY-MM-DD. */
export const weeklyTitle = (kind, now = Date.now()) => `${BOT_ISSUES[kind].title} (${new Date(now).toISOString().slice(0, 10)})`;

/** The comment on an earlier list closed by the new one. */
export const REPLACED = "Replaced by this week's list. · Substituída pela lista desta semana.";

/** The comment on an approved pack edited by someone without write access (community-showcase R13). */
export const BACK_TO_REVIEW =
  "This pack was edited after approval and is back in curation review.\n\n---\n\nO pack foi editado depois de aprovado e voltou para a análise da curadoria.";

/** The same comment on an approved tip (community-tips R9). */
export const BACK_TO_REVIEW_TIP =
  "This tip was edited after approval and is back in curation review.\n\n---\n\nA dica foi editada depois de aprovada e voltou para a análise da curadoria.";

/** The same comment on an approved profile (profile-showcase R4). */
export const BACK_TO_REVIEW_PROFILE =
  "This profile was edited after approval and is back in curation review.\n\n---\n\nO perfil foi editado depois de aprovado e voltou para a análise da curadoria.";

/** The same comment on an approved link or removal request (social-links R4). */
export const BACK_TO_REVIEW_SOCIAL =
  "This link was edited after approval and is back in curation review.\n\n---\n\nO link foi editado depois de aprovado e voltou para a análise da curadoria.";

const BACK_TO_REVIEW_TEXT = { pack: BACK_TO_REVIEW, tip: BACK_TO_REVIEW_TIP, profile: BACK_TO_REVIEW_PROFILE, social: BACK_TO_REVIEW_SOCIAL };

/** A small REST client for the repository. A 404 on a single read gives null; any other error throws. */
export function github({ token = "", repo = DEFAULT_REPO, fetchFn = globalThis.fetch } = {}) {
  const headers = {
    accept: "application/vnd.github+json",
    "content-type": "application/json",
    "user-agent": "specialist-agent-github",
    "x-github-api-version": "2022-11-28",
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
  const call = async (method, path, body, { allow404 = false } = {}) => {
    const r = await fetchFn(`https://api.github.com/repos/${repo}${path ? `/${path}` : ""}`, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (allow404 && r.status === 404) return null;
    if (!r.ok) throw Object.assign(new Error(`GitHub answered ${r.status} to ${method} ${path.split("?")[0] || "the repository"}`), { status: r.status });
    return r.status === 204 ? null : r.json();
  };
  // Every page of a list, 100 items at a time, up to the 3,000 files GitHub lists for a pull request.
  const paged = async (path) => {
    const all = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const items = await call("GET", `${path}${path.includes("?") ? "&" : "?"}per_page=${PER_PAGE}&page=${page}`);
      all.push(...items);
      if (items.length < PER_PAGE) break;
    }
    return all;
  };
  return {
    // What the pull request policy reads (scripts/pr-policy.mjs).
    pull: (n) => call("GET", `pulls/${n}`),
    openPulls: () => paged("pulls?state=open"),
    pullFiles: (n) => paged(`pulls/${n}/files`),
    pullCommits: (n) => paged(`pulls/${n}/commits`),
    label: (name) => call("GET", `labels/${encodeURIComponent(name)}`, null, { allow404: true }),
    updateLabel: (name, body) => call("PATCH", `labels/${encodeURIComponent(name)}`, body),
    createLabel: (body) => call("POST", "labels", body),
    // An unknown label gives an empty list: the old name may be gone after the rename.
    openIssues: async (label) => ((await call("GET", `issues?state=open&per_page=100&labels=${encodeURIComponent(label)}`, null, { allow404: true })) ?? []),
    issue: (n) => call("GET", `issues/${n}`),
    updateIssue: (n, body) => call("PATCH", `issues/${n}`, body),
    createIssue: (body) => call("POST", "issues", body),
    comment: (n, body) => call("POST", `issues/${n}/comments`, { body }),
    // The robot's one comment on an issue, found by its hidden mark and edited in place (submit-by-url R13).
    comments: (n) => paged(`issues/${n}/comments`),
    updateComment: (id, body) => call("PATCH", `issues/comments/${id}`, { body }),
    removeLabel: (n, name) => call("DELETE", `issues/${n}/labels/${encodeURIComponent(name)}`, null, { allow404: true }),
    addLabels: (n, labels) => call("POST", `issues/${n}/labels`, { labels }),
    // What the robot watch reads (scripts/robot-watch.mjs): the jobs of a run, 100 at most, with their conclusion.
    runJobs: async (id) => (await call("GET", `actions/runs/${id}/jobs?per_page=${PER_PAGE}`))?.jobs ?? [],
    // What the health report reads (scripts/health.mjs): the default branch, every branch, and one branch with the
    // date of its last commit (no diff, unlike commits/<sha>; 404 when it was deleted meanwhile).
    repository: () => call("GET", ""),
    branches: () => paged("branches"),
    branch: (name) => call("GET", `branches/${encodeURIComponent(name)}`, null, { allow404: true }),
  };
}

/**
 * Makes sure a label exists with its color and description. The new name exists: it is updated (an earlier name that
 * also exists is left alone). Only an earlier name exists: it is renamed, so its issues keep it. Neither: it is created.
 * Returns "updated", "renamed" or "created".
 * Two runs at the same time (workflows in different concurrency groups) can both see only the old name: the second
 * rename then gets 404 (the old name is gone) or 422 (the new name exists), and the second create gets 422
 * (already_exists). Then the new label is read again and, when it exists, updated, as `gh label create --force` did.
 */
export async function ensureLabel(gh, name) {
  const spec = LABELS[name];
  if (!spec) throw new Error(`unknown label: ${name}`);
  const fields = { color: spec.color, description: spec.description };
  const update = async () => {
    await gh.updateLabel(name, { new_name: name, ...fields });
    return "updated";
  };
  const raced = async (error) => {
    if (![404, 422].includes(error?.status) || !(await gh.label(name))) throw error;
    return update();
  };
  if (await gh.label(name)) return update();
  for (const old of spec.old) {
    if (await gh.label(old)) {
      try {
        await gh.updateLabel(old, { new_name: name, ...fields });
        return "renamed";
      } catch (error) {
        return raced(error);
      }
    }
  }
  try {
    await gh.createLabel({ name, ...fields });
    return "created";
  } catch (error) {
    return raced(error);
  }
}

/** The open issues with the label under any of its names, without pull requests, each once. */
export async function openWithLabel(gh, name) {
  const seen = new Map();
  for (const label of labelNames(name)) for (const i of await gh.openIssues(label)) if (!i.pull_request && !seen.has(i.number)) seen.set(i.number, i);
  return [...seen.values()];
}

/** Closes the earlier open lists of that kind (new or old title) and opens this week's. Returns { closed, created }. */
export async function postWeeklyList(gh, kind, body, now = Date.now()) {
  const spec = BOT_ISSUES[kind];
  if (!spec?.dated) throw new Error(`not a weekly list: ${kind}`);
  await ensureLabel(gh, spec.label);
  const closed = [];
  for (const i of await openWithLabel(gh, spec.label)) {
    if (!isBotIssue(kind, i.title)) continue;
    await gh.comment(i.number, REPLACED);
    await gh.updateIssue(i.number, { state: "closed", state_reason: "not_planned" });
    closed.push(i.number);
  }
  const created = await gh.createIssue({ title: weeklyTitle(kind, now), body, labels: [spec.label] });
  return { closed, created: created?.number ?? null };
}

/** The number of the open standing issue of that kind; one with an earlier title gets the new one; none: it is opened. */
export async function standingIssue(gh, kind, body) {
  const spec = BOT_ISSUES[kind];
  if (!spec || spec.dated) throw new Error(`not a standing issue: ${kind}`);
  await ensureLabel(gh, spec.label);
  const found = (await openWithLabel(gh, spec.label)).filter((i) => isBotIssue(kind, i.title)).sort((a, b) => a.number - b.number)[0];
  if (found) {
    if (found.title !== spec.title) await gh.updateIssue(found.number, { title: spec.title });
    return found.number;
  }
  return (await gh.createIssue({ title: spec.title, body, labels: [spec.label] })).number;
}

/**
 * An approved pack (or a tip, a profile or a link, by `kind`) goes back to review: the approval label leaves under any name,
 * in-review comes in, and a comment says why.
 */
export async function backToReview(gh, n, kind = "pack") {
  await ensureLabel(gh, "in-review");
  const issue = await gh.issue(n);
  for (const l of issue?.labels ?? []) {
    const name = typeof l === "string" ? l : l?.name;
    if (hasLabel([name], "approved")) await gh.removeLabel(n, name);
  }
  await gh.addLabels(n, ["in-review"]);
  await gh.comment(n, BACK_TO_REVIEW_TEXT[kind] ?? BACK_TO_REVIEW);
}

/** The robot's one comment on an issue, by the hidden mark on its first line: edited, or created when there is none. */
export async function upsertComment(gh, issue, body, marker) {
  const mine = (await gh.comments(issue)).filter((c) => c?.user?.login === "github-actions[bot]" && String(c.body || "").startsWith(marker)).pop();
  if (mine) {
    await gh.updateComment(mine.id, body);
    return "edited";
  }
  await gh.comment(issue, body);
  return "created";
}

async function main([command, ...args]) {
  const gh = github({ token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "", repo: process.env.GITHUB_REPOSITORY || DEFAULT_REPO });
  if (command === "labels") {
    const names = args.includes("--all") ? Object.keys(LABELS) : args;
    if (!names.length) throw new Error("no label given");
    for (const name of names) console.error(`Label ${name}: ${await ensureLabel(gh, name)}.`);
  } else if (command === "weekly-list") {
    const [kind, file] = args;
    const { closed, created } = await postWeeklyList(gh, kind, readFileSync(file, "utf8"));
    console.error(`Opened #${created}; closed ${closed.length} earlier list(s).`);
  } else if (command === "standing-issue") {
    const [kind, file] = args;
    console.log(await standingIssue(gh, kind, readFileSync(file, "utf8")));
  } else if (command === "back-to-review") {
    const n = Number(args[0]);
    if (!Number.isInteger(n) || n < 1) throw new Error("issue number missing");
    const kind = args[1] ?? "pack";
    if (!Object.hasOwn(BACK_TO_REVIEW_TEXT, kind)) throw new Error(`unknown kind: ${kind}`);
    await backToReview(gh, n, kind);
  } else {
    throw new Error(`unknown command: ${command ?? ""}`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
