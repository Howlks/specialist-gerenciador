#!/usr/bin/env node
// Looks on YouTube (YouTube Data API) for new videos about a share of the catalog items and writes a comment for
// the curation. It only suggests: nothing gets into data/catalog.json on its own, and the comment holds the only copy
// of the API data, which the cleanup deletes after 28 days. docs/specs/operations/video-suggestions.md
//
// Usage (the Action runs each mode in its own step):
//   GITHUB_TOKEN=... node scripts/video-suggestions.mjs cleanup             deletes the robot's comments older than 28 days
//   GITHUB_TOKEN=... node scripts/video-suggestions.mjs live > live.json    video ids in the robot's live comments
//   SA_YOUTUBE_API_KEY=... node scripts/video-suggestions.mjs search --live live.json > sugestoes.md
//   node scripts/video-suggestions.mjs issue-body                           fixed body of the standing issue
// search reads SA_VIDEO_ITEMS (up to 24 comma-separated ids) and SA_VIDEO_SINCE_DAYS (1 to 365) for a backfill.
// Logs carry only counts. The key goes only in the x-goog-api-key header, never in a URL, a log line or an error.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { videoPlatform } from "../packages/core/src/media.ts";
import { MAX_VIDEOS } from "./validate.mjs";
import { BOT_ISSUES } from "./github.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DAY = 864e5;
const WEEK = 7 * DAY;
const API = "https://youtube.googleapis.com/youtube/v3";

export const MARKER = "<!-- video-suggestions -->";
export const ROBOT = "github-actions[bot]";
// The standing issue and its label: one definition in scripts/github.mjs, which also finds the issue under its old title.
export const ISSUE_TITLE = BOT_ISSUES.videos.title;
export const LABEL = BOT_ISSUES.videos.label;
export const NO_KEY = "SA_YOUTUBE_API_KEY ausente: sugestões de vídeos desligadas";
export const PER_RUN = 24;
export const MAX_SEARCHES = 48;
export const MAX_LIST_CALLS = 10;
export const LIST_BATCH = 50;
export const PER_ITEM = 3;
export const MIN_SECONDS = 60;
export const KEEP_DAYS = 28;
// The cleanup runs every day (the daily cron of the workflow), so a comment is gone by day KEEP_DAYS + 1 = 29, within the 30 days.
export const CLEANUP_EVERY_DAYS = 1;
// GitHub refuses a comment over 65,536 characters; the escaping makes titles longer, so whole items are left out past this.
export const MAX_COMMENT = 60000;
const REPO = "Howlks/specialist-gerenciador";
const previewUrl = (repo) => `https://github.com/${repo}/blob/v3/docs/PREVIEW.md#creator-videos`;

// ---------- Which items (R3 to R5)

const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** The items with fewer than MAX_VIDEOS videos, sorted by id. */
export const eligibleItems = (catalog) => catalog.items.filter((i) => (Array.isArray(i.videos) ? i.videos.length : 0) < MAX_VIDEOS).sort(byId);

/** This week's share of the eligible items and the search window: { items, cycle, slot, publishedAfter }. */
export function rotation(eligible, now) {
  const cycle = Math.max(1, Math.ceil(eligible.length / PER_RUN));
  const slot = Math.floor(now / WEEK) % cycle;
  const items = eligible.filter((_, n) => n % cycle === slot).slice(0, PER_RUN);
  return { items, cycle, slot, publishedAfter: new Date(now - (cycle + 1) * WEEK).toISOString() };
}

/** The `items` input: up to 24 known ids, no repeats. Throws with a message for the log. */
export function parseItemsInput(text, catalog) {
  const ids = [...new Set(String(text ?? "").split(",").map((s) => s.trim()).filter(Boolean))];
  if (ids.length > PER_RUN) throw new Error(`"items" aceita até ${PER_RUN} ids (${ids.length} recebidos).`);
  const known = new Map(catalog.items.map((i) => [i.id, i]));
  const unknown = ids.filter((id) => !known.has(id));
  if (unknown.length) throw new Error(`"items" com id fora do catálogo: ${unknown.join(", ")}`);
  return ids.map((id) => known.get(id));
}

/** The `since_days` input: empty gives null; otherwise an integer from 1 to 365. Throws with a message for the log. */
export function parseSinceDays(text) {
  const v = String(text ?? "").trim();
  if (!v) return null;
  if (!/^\d+$/.test(v) || Number(v) < 1 || Number(v) > 365) throw new Error(`"since_days" precisa ser um número inteiro de 1 a 365.`);
  return Number(v);
}

/** The items of this run and the window: the rotation, or the Run workflow inputs. */
export function planRun({ catalog, now, itemsInput = "", sinceDaysInput = "" }) {
  const requested = parseItemsInput(itemsInput, catalog);
  const sinceDays = parseSinceDays(sinceDaysInput);
  const turn = rotation(eligibleItems(catalog), now);
  const items = requested.length ? requested : turn.items;
  const publishedAfter = sinceDays ? new Date(now - sinceDays * DAY).toISOString() : turn.publishedAfter;
  return { items, publishedAfter, cycle: turn.cycle, slot: turn.slot, manual: requested.length > 0 };
}

// ---------- Search (R6 to R10)

/** The two searches of an item: pt first, then en. */
export function queriesFor(item) {
  return [
    { lang: "pt", q: item.videoQuery ?? item.name },
    { lang: "en", q: item.videoQuery ?? item.en?.name ?? item.name },
  ];
}

/** The search.list address. It never carries the key. */
export function searchUrl({ q, lang, publishedAfter }) {
  const p = new URLSearchParams({ part: "snippet", type: "video", maxResults: "10", order: "relevance", safeSearch: "moderate", videoEmbeddable: "true", relevanceLanguage: lang, publishedAfter, q });
  return `${API}/search?${p}`;
}

/** The videos.list address for up to 50 ids. It never carries the key. */
export const listUrl = (ids) => `${API}/videos?${new URLSearchParams({ part: "snippet,contentDetails,status", id: ids.join(",") })}`;

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'" };
const decode = (s) => String(s ?? "").replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
  if (ENTITIES[e.toLowerCase()]) return ENTITIES[e.toLowerCase()];
  if (/^#x/i.test(e)) return String.fromCodePoint(parseInt(e.slice(2), 16));
  if (/^#\d/.test(e)) return String.fromCodePoint(Number(e.slice(1)));
  return m;
});
/** Lowercase, hyphens and underscores read as spaces, the search snippet's HTML entities decoded. */
export const normalize = (s) => decode(s).toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();

/** A search result stays only when its title or description names the query or the repository name. */
export function isRelevant(snippet, { query, repo }) {
  const text = `${normalize(snippet?.title)} \n ${normalize(snippet?.description)}`;
  const names = [query, String(repo || "").split("/")[1]].map(normalize).filter((n) => n.length >= 2);
  return names.some((n) => text.includes(n));
}

/** Seconds of an ISO 8601 duration (PT1H2M3S, P1DT2H), or NaN. */
export function parseDuration(iso) {
  const m = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(String(iso || ""));
  if (!m || iso === "P" || /T$/.test(iso)) return NaN;
  const [, w = 0, d = 0, h = 0, min = 0, s = 0] = m;
  return Number(w) * 604800 + Number(d) * 86400 + Number(h) * 3600 + Number(min) * 60 + Number(s);
}

/** videos.list filter: at least 60 s, not live or upcoming, public and embeddable. */
export function keepVideo(v) {
  return parseDuration(v?.contentDetails?.duration) >= MIN_SECONDS
    && v?.snippet?.liveBroadcastContent === "none"
    && v?.status?.privacyStatus === "public"
    && v?.status?.embeddable !== false;
}

const YOUTUBE_ID = /^[\w-]{11}$/;
/** The YouTube ids already in the item's videos (only links the core accepts). */
export function existingIds(item) {
  const ids = new Set();
  for (const v of Array.isArray(item.videos) ? item.videos : []) {
    if (videoPlatform(v?.url) === "youtube") ids.add(new URL(v.url).searchParams.get("v"));
  }
  return ids;
}

/** A comment the robot wrote with the marker. */
export const isRobotComment = (c) => c?.user?.login === ROBOT && String(c?.body || "").includes(MARKER);

/** The video ids in the robot's live comments. */
export function liveIdsFrom(comments) {
  const ids = new Set();
  for (const c of comments) if (isRobotComment(c)) for (const m of c.body.matchAll(/watch\?v=([\w-]{11})/g)) ids.add(m[1]);
  return ids;
}

/** The robot's marked comments older than 28 days (R17). The daily cleanup deletes them by day 29. */
export const expiredComments = (comments, now) => comments.filter((c) => isRobotComment(c) && now - Date.parse(c.created_at) > KEEP_DAYS * DAY);

// The reason of a Google API error ("quotaExceeded", "keyInvalid"...), never its message, which could echo the request.
async function errorReason(resp) {
  try {
    const e = (await resp.json())?.error || {};
    // The quota or key reason may sit in `errors` (keyInvalid) or in `details` (API_KEY_INVALID).
    const reasons = [...(e.errors || []), ...(e.details || [])].map((x) => String(x?.reason || "")).filter(Boolean);
    return reasons.find((r) => QUOTA.has(r) || /key/i.test(r)) || reasons[0] || String(e.status || "");
  } catch {
    return "";
  }
}

// An answer that means every next call fails the same way: the quota or the key.
const QUOTA = new Set(["quotaExceeded", "dailyLimitExceeded", "rateLimitExceeded"]);
const fatal = (status, reason) => QUOTA.has(reason) || status === 401 || status === 403 || (status === 400 && /key|API_KEY/i.test(reason));

class ApiError extends Error {
  constructor(status, reason) {
    super(`YouTube respondeu ${status}${reason ? ` (${reason})` : ""}`);
    this.status = status;
    this.reason = reason;
    this.stop = fatal(status, reason);
    this.quota = QUOTA.has(reason);
  }
}

async function call(url, { key, fetchFn }) {
  let resp;
  try {
    resp = await fetchFn(url, { headers: { "x-goog-api-key": key, accept: "application/json" } });
  } catch {
    // The network error text is not logged: it is not ours and could carry the request.
    throw new ApiError(0, "rede");
  }
  if (!resp.ok) throw new ApiError(resp.status, await errorReason(resp));
  return resp.json();
}

/**
 * Searches the items and picks up to 3 videos per item. Never throws for an API error.
 * Returns { code, text, stats } where text is the comment ("" when there is nothing to post).
 */
export async function runSuggestions({ key = "", fetchFn = fetch, now = Date.now(), catalog, liveIds = new Set(), log = console.error, itemsInput = "", sinceDaysInput = "", repo = REPO } = {}) {
  if (!key) {
    log(NO_KEY);
    return { code: 0, text: "", stats: null };
  }
  let plan;
  try {
    plan = planRun({ catalog, now, itemsInput, sinceDaysInput });
  } catch (error) {
    log(error.message);
    return { code: 1, text: "", stats: null };
  }
  const stats = { items: plan.items.length, searches: 0, failed: 0, lists: 0, candidates: 0, kept: 0, stoppedAt: null, quota: false };
  const shown = new Set(liveIds);
  const found = []; // { item, candidates: [{ id, lang }] }
  let stop = null;
  for (const item of plan.items) {
    const have = existingIds(item);
    const candidates = [];
    for (const { lang, q } of queriesFor(item)) {
      if (stop || stats.searches >= MAX_SEARCHES) break;
      stats.searches++;
      try {
        const data = await call(searchUrl({ q, lang, publishedAfter: plan.publishedAfter }), { key, fetchFn });
        for (const r of data.items || []) {
          const id = r?.id?.videoId;
          if (!YOUTUBE_ID.test(String(id)) || have.has(id) || shown.has(id)) continue;
          if (!isRelevant(r.snippet, { query: q, repo: item.repo })) continue;
          shown.add(id);
          candidates.push({ id, lang });
        }
      } catch (error) {
        stats.failed++;
        log(`Busca ${stats.searches} falhou: ${error.message}`);
        if (error.stop) {
          stop = error;
          stats.stoppedAt = item.id;
          stats.quota = error.quota;
        }
      }
    }
    if (candidates.length) found.push({ item, candidates });
    if (stop) break;
  }
  if (stats.searches > 0 && stats.failed === stats.searches) {
    log("Todas as buscas falharam (cota ou chave).");
    return { code: 1, text: "", stats };
  }
  // videos.list: details of every candidate, 50 ids per call, at most 10 calls.
  const ids = found.flatMap((f) => f.candidates.map((c) => c.id));
  stats.candidates = ids.length;
  const details = new Map();
  // search.list has its own quota bucket: after a quotaExceeded there, videos.list still checks what was found. A refused
  // key stops it too, and a quota error of videos.list itself stops the rest of the calls.
  let listStop = Boolean(stop && !stop.quota);
  for (let n = 0; n < ids.length && !listStop && stats.lists < MAX_LIST_CALLS; n += LIST_BATCH) {
    stats.lists++;
    try {
      const data = await call(listUrl(ids.slice(n, n + LIST_BATCH)), { key, fetchFn });
      for (const v of data.items || []) details.set(v.id, v);
    } catch (error) {
      log(`Consulta de detalhes ${stats.lists} falhou: ${error.message}`);
      if (error.stop) {
        listStop = true;
        stats.quota = stats.quota || error.quota;
      }
    }
  }
  const sections = [];
  for (const { item, candidates } of found) {
    const videos = candidates
      .filter((c) => details.has(c.id) && keepVideo(details.get(c.id)))
      .slice(0, PER_ITEM)
      .map((c) => ({ ...c, video: details.get(c.id) }));
    if (videos.length) sections.push({ item, videos });
  }
  stats.kept = sections.reduce((n, s) => n + s.videos.length, 0);
  log(`Itens: ${stats.items}; buscas: ${stats.searches} (${stats.failed} com erro); consultas de detalhes: ${stats.lists}; candidatos: ${stats.candidates}; sugestões: ${stats.kept}.`);
  const text = sections.length ? commentBody({ now, plan, stats, sections, repo }) : "";
  return { code: 0, text, stats };
}

// ---------- Output (R13 to R16)

// Numeric references for the characters HTML and Markdown read, and for @ (no mention), # (no issue link) and : (no
// autolink or emoji code). The text stays the same once rendered: nothing is cut or reworded (Developer Policies III.C.5).
const SPECIAL = /[&<>"'@#:[\]()*_`|~!{}\\+=$^]/g;
export const escapeText = (s) => String(s ?? "").replace(/[\r\n\t\u0000-\u001f\u007f]+/g, " ").replace(SPECIAL, (c) => `&#${c.codePointAt(0)};`);

/** 754 s gives 12:34; 3723 s gives 1:02:03. */
export function formatDuration(seconds) {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

const safeCode = (s) => String(s ?? "").replace(/[^\w.-]/g, "");

/** The language the video declares, otherwise the search language with "?". */
export const languageOf = (video, searchLang) => safeCode(video?.snippet?.defaultAudioLanguage || video?.snippet?.defaultLanguage) || `${searchLang}?`;

function videoLine({ id, lang, video }) {
  const sn = video.snippet || {};
  const channel = /^UC[\w-]{22}$/.test(String(sn.channelId)) ? ` · https://www.youtube.com/channel/${sn.channelId}` : "";
  const date = /^\d{4}-\d{2}-\d{2}/.test(String(sn.publishedAt)) ? sn.publishedAt.slice(0, 10) : "?";
  return `- [ ] **${escapeText(sn.title)}** · ${escapeText(sn.channelTitle)} · https://www.youtube.com/watch?v=${id}${channel} · ${languageOf(video, lang)} · ${formatDuration(parseDuration(video.contentDetails?.duration))} · ${date}`;
}

/** The comment: header with the date, the items, the quota and the source; one heading per item; the checklist. */
export function commentBody({ now, plan, stats, sections, repo = REPO }) {
  const date = new Date(now).toISOString().slice(0, 10);
  const how = plan.manual ? "chosen in Run workflow · escolhidos no Run workflow" : `rotation ${plan.slot + 1} of ${plan.cycle} · rodízio ${plan.slot + 1} de ${plan.cycle}`;
  const parts = [
    MARKER,
    `## Video suggestions · Sugestões de vídeos · ${date}`,
    "",
    `Items searched · Itens buscados (${plan.items.length}, ${how}): ${plan.items.map((i) => `\`${i.id}\``).join(", ")}`,
    `Videos published since · Vídeos publicados desde ${plan.publishedAfter.slice(0, 10)}.`,
    `Quota used · Cota usada: ${stats.searches} of ${MAX_SEARCHES} searches (search.list, 100 a day) and ${stats.lists} detail call(s) (videos.list) · ${stats.searches} de ${MAX_SEARCHES} buscas (search.list, 100 por dia) e ${stats.lists} consulta(s) de detalhes (videos.list).`,
    "Source · Fonte: YouTube (YouTube Data API)",
  ];
  if (stats.quota) parts.push("", `> YouTube quota exhausted: the search stopped at \`${stats.stoppedAt ?? "videos.list"}\`; the next items wait for the next run. · Cota do YouTube esgotada: a busca parou em \`${stats.stoppedAt ?? "videos.list"}\`; os itens seguintes ficam para a próxima rodada.`);
  else if (stats.stoppedAt) parts.push("", `> YouTube refused the key: the search stopped at \`${stats.stoppedAt}\`. · O YouTube recusou a chave: a busca parou em \`${stats.stoppedAt}\`.`);
  else if (stats.failed) parts.push("", `> ${stats.failed} search(es) failed · ${stats.failed} busca(s) falharam.`);
  const footer = `\n\nBefore adding one, follow [docs/PREVIEW.md](${previewUrl(repo)}): the oEmbed check is mandatory and the only source of \`title\`, \`creator\` and \`channel\`. This list is deleted after 28 days. · Antes de adicionar, siga o docs/PREVIEW.md: a checagem oEmbed é obrigatória e é a única fonte de \`title\`, \`creator\` e \`channel\`. Esta lista some em 28 dias.\n`;
  // Whole items only, in order, while the comment stays under MAX_COMMENT: a title is never cut (Developer Policies
  // III.C.5). The room kept for the note fits 24 ids.
  const noteRoom = 3000;
  let size = parts.join("\n").length + footer.length + noteRoom;
  const cut = [];
  for (const { item, videos } of sections) {
    const block = ["", `### ${escapeText(item.name)} (\`${item.id}\`)`, ...videos.map(videoLine)];
    const length = block.join("\n").length + 1;
    if (cut.length || size + length > MAX_COMMENT) {
      cut.push(item);
      continue;
    }
    size += length;
    parts.push(...block);
  }
  if (cut.length) {
    const list = cut.map((i) => `\`${i.id}\``).join(", ");
    parts.push("", `> Comment size limit: ${cut.length} item(s) left out (${list}); they may come back in a later run. · Comentário no limite de tamanho: ${cut.length} item(ns) ficaram de fora (${list}) e podem voltar numa próxima rodada.`);
  }
  return parts.join("\n") + footer;
}

/** The fixed body of the standing issue: no API data. */
export function issueBody(repo = REPO) {
  return `Once a week, the **Suggest videos** robot looks on YouTube (YouTube Data API) for new videos about part of the catalog items and comments here. They are only suggestions: nothing gets into the catalog on its own.

For each checked video: make sure it shows the tool, run the oEmbed check and copy \`title\`, \`creator\` and \`channel\` from its answer, as [docs/PREVIEW.md](${previewUrl(repo)}) says. Each comment is deleted after 28 days.

---

Uma vez por semana, o robô **Sugerir vídeos** procura no YouTube (YouTube Data API) vídeos novos sobre parte dos itens do catálogo e comenta aqui. São só sugestões: nada entra no catálogo sozinho.

Para cada vídeo marcado: confira se ele mostra a ferramenta, faça a checagem oEmbed e copie \`title\`, \`creator\` e \`channel\` da resposta, como manda o [docs/PREVIEW.md](${previewUrl(repo)}). Cada comentário é apagado depois de 28 dias.
`;
}

// ---------- GitHub: the robot's comments (R14, R17)

function github({ token, repo, fetchFn }) {
  const headers = { accept: "application/vnd.github+json", "user-agent": "specialist-agent-videos", "x-github-api-version": "2022-11-28", ...(token ? { authorization: `Bearer ${token}` } : {}) };
  const get = async (path) => {
    const out = [];
    for (let page = 1; page <= 20; page++) {
      const resp = await fetchFn(`https://api.github.com/repos/${repo}/${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`, { headers });
      if (!resp.ok) throw new Error(`GitHub respondeu ${resp.status}`);
      const list = await resp.json();
      out.push(...list);
      if (list.length < 100) break;
    }
    return out;
  };
  const del = async (id) => {
    const resp = await fetchFn(`https://api.github.com/repos/${repo}/issues/comments/${id}`, { method: "DELETE", headers });
    if (!resp.ok && resp.status !== 404) throw new Error(`GitHub respondeu ${resp.status}`);
  };
  return { get, del };
}

/** Every comment on the issues with the label videos, open or closed. */
export async function labeledComments({ token, repo, fetchFn = fetch }) {
  const gh = github({ token, repo, fetchFn });
  const issues = await gh.get(`issues?labels=${LABEL}&state=all`);
  const comments = [];
  for (const issue of issues) comments.push(...(await gh.get(`issues/${issue.number}/comments`)));
  return comments;
}

/** Deletes the robot's marked comments older than 28 days. Returns { code, deleted }. */
export async function runCleanup({ token, repo, fetchFn = fetch, now = Date.now(), log = console.error } = {}) {
  try {
    const comments = await labeledComments({ token, repo, fetchFn });
    const old = expiredComments(comments, now);
    const gh = github({ token, repo, fetchFn });
    for (const c of old) await gh.del(c.id);
    log(`Comentários lidos: ${comments.length}; apagados (mais de ${KEEP_DAYS} dias): ${old.length}.`);
    return { code: 0, deleted: old.length };
  } catch (error) {
    log(`Limpeza falhou: ${error.message}`);
    return { code: 1, deleted: 0 };
  }
}

// ---------- Command line

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [mode = "search", ...rest] = process.argv.slice(2);
  const repo = process.env.GITHUB_REPOSITORY || REPO;
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";
  if (mode === "cleanup") {
    process.exitCode = (await runCleanup({ token, repo })).code;
  } else if (mode === "live") {
    try {
      const ids = liveIdsFrom(await labeledComments({ token, repo }));
      console.error(`Vídeos em comentários vivos: ${ids.size}.`);
      console.log(JSON.stringify([...ids]));
    } catch (error) {
      console.error(`Leitura dos comentários falhou: ${error.message}`);
      process.exitCode = 1;
    }
  } else if (mode === "issue-body") {
    process.stdout.write(issueBody(repo));
  } else if (mode === "search") {
    const at = rest.indexOf("--live");
    const liveIds = at >= 0 && rest[at + 1] ? new Set(JSON.parse(readFileSync(rest[at + 1], "utf8"))) : new Set();
    const catalog = JSON.parse(readFileSync(join(ROOT, "data/catalog.json"), "utf8"));
    const { code, text } = await runSuggestions({
      key: process.env.SA_YOUTUBE_API_KEY || "",
      catalog,
      liveIds,
      repo,
      itemsInput: process.env.SA_VIDEO_ITEMS || "",
      sinceDaysInput: process.env.SA_VIDEO_SINCE_DAYS || "",
    });
    if (text) process.stdout.write(text);
    process.exitCode = code;
  } else {
    console.error(`Modo desconhecido: ${mode} (use cleanup, live, search ou issue-body).`);
    process.exitCode = 1;
  }
}
