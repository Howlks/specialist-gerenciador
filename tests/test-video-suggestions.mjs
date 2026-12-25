// Weekly video suggestions (scripts/video-suggestions.mjs): rotation, search filters, quota, the comment and the
// cleanup. docs/specs/operations/video-suggestions.md. No network: a fake fetch answers with the recorded files in
// tests/fixtures/youtube/, which follow the YouTube Data API v3 answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CLEANUP_EVERY_DAYS, KEEP_DAYS, MARKER, MAX_COMMENT, MAX_SEARCHES, NO_KEY, ROBOT,
  commentBody, eligibleItems, escapeText, existingIds, expiredComments, formatDuration, isRelevant, issueBody, keepVideo,
  liveIdsFrom, parseDuration, parseItemsInput, parseSinceDays, planRun, queriesFor, rotation, runCleanup, runSuggestions,
} from "../scripts/video-suggestions.mjs";
import { MAX_VIDEOS, validateCatalog, validateVideoQuery } from "../scripts/validate.mjs";
import { buildPublicCatalog } from "../scripts/public-catalog.mjs";

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/youtube/${name}.json`, import.meta.url), "utf8"));
const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), "utf8"));
const DAY = 864e5;
const WEEK = 7 * DAY;
const NOW = Date.parse("2026-12-08T11:29:00Z");
const KEY = "fake-youtube-key-for-tests";

const video = (id) => ({ url: `https://www.youtube.com/watch?v=${id}`, title: "t", creator: "c", channel: "https://www.youtube.com/@c", checked: "2026-11-01" });
const ollama = { id: "ollama", name: "Ollama", repo: "ollama/ollama", en: {}, videos: [video("EXISTING001")] };
const catalogOf = (items) => ({ items, packs: [] });
const many = (n) => Array.from({ length: n }, (_, k) => ({ id: `item-${String(k).padStart(3, "0")}`, name: `Tool ${k}`, repo: `o/tool-${k}` }));

/** A fake fetch: search by relevanceLanguage, videos.list by id, or the answer `route` gives. Records every call. */
function fakeFetch(route = () => null) {
  const calls = [];
  const fetchFn = async (url, init = {}) => {
    calls.push({ url, init });
    const u = new URL(url);
    const custom = route(u, calls.length);
    const answer = custom ?? (u.pathname.endsWith("/search")
      ? { status: 200, body: fixture(u.searchParams.get("relevanceLanguage") === "pt" ? "search-pt" : "search-en") }
      : { status: 200, body: { ...fixture("videos-list"), items: fixture("videos-list").items.filter((v) => u.searchParams.get("id").split(",").includes(v.id)) } });
    return { ok: answer.status < 300, status: answer.status, json: async () => answer.body };
  };
  return { fetchFn, calls };
}
const logs = () => {
  const lines = [];
  return { lines, log: (l) => lines.push(String(l)) };
};
const ids = (text) => [...text.matchAll(/watch\?v=([\w-]{11})/g)].map((m) => m[1]);

test("rotation: items under MAX_VIDEOS by id, a 6-week cycle for 144 items, every item once per cycle and a window with one extra week (R3, R4)", () => {
  const full = { id: "aaa-full", name: "Full", repo: "o/full", videos: Array.from({ length: MAX_VIDEOS }, (_, k) => video(`full${String(k).padStart(7, "0")}`)) };
  const eligible = eligibleItems(catalogOf([...many(144).reverse(), full]));
  assert.equal(eligible.length, 144);
  assert.equal(eligible[0].id, "item-000");
  const seen = [];
  for (let w = 0; w < 6; w++) {
    const turn = rotation(eligible, NOW + w * WEEK);
    assert.equal(turn.cycle, 6);
    assert.equal(turn.items.length, 24);
    assert.equal(turn.publishedAfter, new Date(NOW + w * WEEK - 7 * WEEK).toISOString());
    seen.push(...turn.items.map((i) => i.id));
  }
  assert.equal(new Set(seen).size, 144, "six weeks cover every eligible item once");
  const slot = Math.floor(NOW / WEEK) % 6;
  assert.deepEqual(rotation(eligible, NOW).items.map((i) => i.id), eligible.filter((_, n) => n % 6 === slot).map((i) => i.id));
  assert.deepEqual(rotation(eligible, NOW).items, rotation(eligible, NOW + 6 * WEEK).items);
  // 145 items: 7 weeks, still at most 24 a run.
  const seven = rotation(eligibleItems(catalogOf(many(145))), NOW);
  assert.equal(seven.cycle, 7);
  assert.ok(seven.items.length <= 24);
  assert.deepEqual(rotation([], NOW).items, []);
});

test("Run workflow inputs: up to 24 known ids and since_days from 1 to 365 (R5)", () => {
  const catalog = catalogOf(many(30));
  assert.deepEqual(parseItemsInput(" item-001, item-002 ,item-001,", catalog).map((i) => i.id), ["item-001", "item-002"]);
  assert.throws(() => parseItemsInput(many(25).map((i) => i.id).join(","), catalog), /até 24/);
  assert.throws(() => parseItemsInput("item-001,nope", catalog), /nope/);
  assert.equal(parseSinceDays(""), null);
  assert.equal(parseSinceDays("365"), 365);
  for (const bad of ["0", "366", "1.5", "-3", "abc"]) assert.throws(() => parseSinceDays(bad), /1 a 365/);
  const plan = planRun({ catalog, now: NOW, itemsInput: "item-029", sinceDaysInput: "90" });
  assert.deepEqual(plan.items.map((i) => i.id), ["item-029"]);
  assert.equal(plan.publishedAfter, new Date(NOW - 90 * DAY).toISOString());
  assert.equal(plan.manual, true);
});

test("a bad input stops the run with exit 1 before any request (R5)", async () => {
  const { fetchFn, calls } = fakeFetch();
  const { log, lines } = logs();
  const out = await runSuggestions({ key: KEY, fetchFn, now: NOW, catalog: catalogOf([ollama]), log, itemsInput: "nope" });
  assert.equal(out.code, 1);
  assert.equal(calls.length, 0);
  assert.match(lines.join("\n"), /nope/);
});

test("two searches per item with the policy parameters, pt with the name and en with en.name, videoQuery first (R6, R7)", async () => {
  assert.deepEqual(queriesFor({ name: "Nome", en: { name: "Name" } }), [{ lang: "pt", q: "Nome" }, { lang: "en", q: "Name" }]);
  assert.deepEqual(queriesFor({ name: "Nome", videoQuery: "nome app ia", en: { name: "Name" } }), [{ lang: "pt", q: "nome app ia" }, { lang: "en", q: "nome app ia" }]);
  const { fetchFn, calls } = fakeFetch();
  await runSuggestions({ key: KEY, fetchFn, now: NOW, catalog: catalogOf([ollama]), log: () => {}, itemsInput: "ollama" });
  const searches = calls.filter((c) => new URL(c.url).pathname.endsWith("/search")).map((c) => new URL(c.url));
  assert.equal(searches.length, 2);
  for (const u of searches) {
    assert.equal(u.origin + u.pathname, "https://youtube.googleapis.com/youtube/v3/search");
    for (const [k, v] of Object.entries({ part: "snippet", type: "video", maxResults: "10", order: "relevance", safeSearch: "moderate", videoEmbeddable: "true", q: "Ollama" })) assert.equal(u.searchParams.get(k), v, k);
    assert.equal(u.searchParams.get("publishedAfter"), new Date(NOW - 2 * WEEK).toISOString());
  }
  assert.deepEqual(searches.map((u) => u.searchParams.get("relevanceLanguage")), ["pt", "en"]);
  const list = calls.map((c) => new URL(c.url)).filter((u) => u.pathname.endsWith("/videos"));
  assert.equal(list.length, 1);
  assert.equal(list[0].searchParams.get("part"), "snippet,contentDetails,status");
  assert.ok(calls.every((c) => !/statistics/.test(c.url)), "never part=statistics");
});

test("the filters: existing and live ids skipped, the relevance filter, short, live, private and non-embeddable dropped, 3 per item with pt first (R8 to R10)", async () => {
  const { fetchFn } = fakeFetch();
  const out = await runSuggestions({ key: KEY, fetchFn, now: NOW, catalog: catalogOf([ollama]), liveIds: new Set(["liveIdOld01"]), log: () => {}, itemsInput: "ollama" });
  assert.equal(out.code, 0);
  assert.deepEqual(ids(out.text), ["ptVideo0001", "ptVideo0002", "enVideo0001"]);
  assert.equal(out.stats.candidates, 9, "the irrelevant, the existing, the live and the repeated ids never reach videos.list");
  // Without the cap the order is still pt first, then en in the API's order, without the dropped ones.
  const all = await runSuggestions({ key: KEY, fetchFn: fakeFetch().fetchFn, now: NOW, catalog: catalogOf([{ ...ollama, videos: undefined }]), log: () => {}, itemsInput: "ollama" });
  assert.deepEqual(ids(all.text).slice(0, 3), ["ptVideo0001", "ptVideo0002", "enVideo0001"]);
  assert.ok(!ids(all.text).includes("ptShort0003") && !ids(all.text).includes("ptLive00004"));
  assert.ok(!ids(all.text).includes("enPriv00002") && !ids(all.text).includes("enNoEmb0003"));
});

test("the pieces of the filters: relevance, duration and keepVideo, existing and live ids (R8, R9)", () => {
  assert.ok(isRelevant({ title: "Tutorial de Open-WebUI" }, { query: "open webui", repo: "x/y" }));
  assert.ok(isRelevant({ title: "x", description: "using open_webui today" }, { query: "Open WebUI", repo: "x/y" }));
  assert.ok(isRelevant({ title: "comfy &amp; ComfyUI" }, { query: "nada", repo: "comfyanonymous/ComfyUI" }));
  assert.ok(!isRelevant({ title: "Receita de bolo", description: "" }, { query: "Ollama", repo: "ollama/ollama" }));
  assert.equal(parseDuration("PT12M34S"), 754);
  assert.equal(parseDuration("PT1H2M3S"), 3723);
  assert.equal(parseDuration("P1DT1S"), 86401);
  assert.equal(parseDuration("P0D"), 0);
  assert.ok(Number.isNaN(parseDuration("12:34")));
  assert.ok(Number.isNaN(parseDuration("PT")));
  const base = fixture("videos-list").items[0];
  assert.ok(keepVideo(base));
  assert.ok(!keepVideo({ ...base, contentDetails: { duration: "PT59S" } }));
  assert.ok(keepVideo({ ...base, contentDetails: { duration: "PT60S" } }));
  assert.ok(!keepVideo({ ...base, snippet: { ...base.snippet, liveBroadcastContent: "upcoming" } }));
  assert.ok(!keepVideo({ ...base, status: { ...base.status, privacyStatus: "private" } }));
  assert.ok(!keepVideo({ ...base, status: { ...base.status, embeddable: false } }));
  assert.deepEqual([...existingIds({ videos: [video("EXISTING001"), { url: "https://www.instagram.com/p/abcde/" }, { url: "https://youtu.be/x" }] })], ["EXISTING001"]);
  const comments = [
    { user: { login: ROBOT }, body: `${MARKER}\n- [ ] x · https://www.youtube.com/watch?v=liveIdOld01` },
    { user: { login: "someone" }, body: `${MARKER}\nhttps://www.youtube.com/watch?v=personId001` },
    { user: { login: ROBOT }, body: "no marker https://www.youtube.com/watch?v=noMarker001" },
  ];
  assert.deepEqual([...liveIdsFrom(comments)], ["liveIdOld01"]);
});

test("at most 48 searches a run (R11)", async () => {
  const { fetchFn, calls } = fakeFetch((u) => (u.pathname.endsWith("/search") ? { status: 200, body: { items: [] } } : null));
  const out = await runSuggestions({ key: KEY, fetchFn, now: NOW, catalog: catalogOf(many(30)), log: () => {}, itemsInput: many(24).map((i) => i.id).join(",") });
  assert.equal(calls.length, 48);
  assert.equal(out.stats.searches, MAX_SEARCHES);
  assert.equal(out.code, 0);
  assert.equal(out.text, "", "nothing found: no comment");
});

test("a 403 quotaExceeded stops the searches and posts what was found with a note (R12)", async () => {
  const { fetchFn, calls } = fakeFetch((u, n) => (u.pathname.endsWith("/search") && n >= 3 ? { status: 403, body: fixture("error-quota-exceeded") } : null));
  const second = { id: "zz-other", name: "Other", repo: "o/other" };
  const { log, lines } = logs();
  const out = await runSuggestions({ key: KEY, fetchFn, now: NOW, catalog: catalogOf([ollama, second, ...many(3)]), log, itemsInput: "ollama,zz-other,item-000" });
  assert.equal(out.code, 0);
  assert.equal(out.stats.searches, 3, "the third call hit the quota; no more searches");
  assert.equal(out.stats.lists, 1, "videos.list has its own bucket and still checks what was found");
  assert.equal(calls.length, 4);
  assert.deepEqual(ids(out.text), ["ptVideo0001", "ptVideo0002", "enVideo0001"]);
  assert.match(out.text, /YouTube quota exhausted: the search stopped at `zz-other`; the next items wait for the next run\. · Cota do YouTube esgotada: a busca parou em `zz-other`/);
  assert.match(lines.join("\n"), /quotaExceeded/);
  // A quota error of videos.list itself stops its calls; with nothing checked there is no comment.
  const list = fakeFetch((u) => (u.pathname.endsWith("/videos") ? { status: 403, body: fixture("error-quota-exceeded") } : null));
  const out2 = await runSuggestions({ key: KEY, fetchFn: list.fetchFn, now: NOW, catalog: catalogOf([ollama]), log: () => {}, itemsInput: "ollama" });
  assert.equal(out2.code, 0);
  assert.equal(out2.stats.lists, 1);
  assert.equal(out2.text, "");
});

test("exit 1 only when every search fails: key refused or every call with an error (R12)", async () => {
  const keyInvalid = fakeFetch(() => ({ status: 400, body: fixture("error-key-invalid") }));
  const out = await runSuggestions({ key: KEY, fetchFn: keyInvalid.fetchFn, now: NOW, catalog: catalogOf(many(5)), log: () => {}, itemsInput: "item-000,item-001" });
  assert.equal(out.code, 1);
  assert.equal(keyInvalid.calls.length, 1, "a refused key stops at the first call");
  const legacy = fakeFetch(() => ({ status: 400, body: { error: { code: 400, errors: [{ reason: "keyInvalid", domain: "usageLimits" }] } } }));
  assert.equal((await runSuggestions({ key: KEY, fetchFn: legacy.fetchFn, now: NOW, catalog: catalogOf(many(5)), log: () => {}, itemsInput: "item-000" })).code, 1);
  assert.equal(legacy.calls.length, 1);
  const down = fakeFetch(() => ({ status: 503, body: {} }));
  const out2 = await runSuggestions({ key: KEY, fetchFn: down.fetchFn, now: NOW, catalog: catalogOf(many(5)), log: () => {}, itemsInput: "item-000,item-001" });
  assert.equal(out2.code, 1);
  assert.equal(down.calls.length, 4, "a server error skips the call and goes on");
  // Some fail, some answer: exit 0.
  const some = fakeFetch((u, n) => (n === 1 ? { status: 503, body: {} } : u.pathname.endsWith("/search") ? { status: 200, body: { items: [] } } : null));
  assert.equal((await runSuggestions({ key: KEY, fetchFn: some.fetchFn, now: NOW, catalog: catalogOf(many(5)), log: () => {}, itemsInput: "item-000" })).code, 0);
});

test("an empty key prints the message, makes no request and exits 0 (R1)", async () => {
  const { fetchFn, calls } = fakeFetch();
  const { log, lines } = logs();
  const out = await runSuggestions({ key: "", fetchFn, now: NOW, catalog: catalogOf([ollama]), log });
  assert.deepEqual(out, { code: 0, text: "", stats: null });
  assert.equal(calls.length, 0);
  assert.deepEqual(lines, [NO_KEY]);
  assert.equal(NO_KEY, "SA_YOUTUBE_API_KEY ausente: sugestões de vídeos desligadas");
});

test("the key goes only in the x-goog-api-key header: never in a URL, a log line, an error or the comment (R1, R16)", async () => {
  for (const route of [() => null, (u, n) => (n === 2 ? { status: 403, body: fixture("error-quota-exceeded") } : null), () => ({ status: 400, body: fixture("error-key-invalid") })]) {
    const { fetchFn, calls } = fakeFetch(route);
    const { log, lines } = logs();
    const out = await runSuggestions({ key: KEY, fetchFn, now: NOW, catalog: catalogOf([ollama]), log, itemsInput: "ollama" });
    assert.ok(calls.length > 0);
    for (const c of calls) {
      assert.ok(!c.url.includes(KEY) && !c.url.includes("key="), c.url);
      assert.equal(c.init.headers["x-goog-api-key"], KEY);
    }
    assert.ok(!lines.join("\n").includes(KEY));
    assert.ok(!out.text.includes(KEY));
  }
  // A network error that carries the request in its text is not logged as is.
  const { log, lines } = logs();
  await runSuggestions({ key: KEY, fetchFn: async (url) => { throw new Error(`fetch failed ${url} ${KEY}`); }, now: NOW, catalog: catalogOf([ollama]), log, itemsInput: "ollama" });
  assert.ok(!lines.join("\n").includes(KEY));
});

test("the logs show only counts, never titles (R16)", async () => {
  const { log, lines } = logs();
  await runSuggestions({ key: KEY, fetchFn: fakeFetch().fetchFn, now: NOW, catalog: catalogOf([ollama]), log, itemsInput: "ollama" });
  const text = lines.join("\n");
  for (const v of fixture("videos-list").items) assert.ok(!text.includes(v.snippet.title) && !text.includes(v.snippet.channelTitle), v.id);
  assert.match(text, /sugestões: 3\./);
});

test("the comment: marker, date, items, quota, source, one heading per item, the checklist line and the PREVIEW pointer (R14)", async () => {
  const out = await runSuggestions({ key: KEY, fetchFn: fakeFetch().fetchFn, now: NOW, catalog: catalogOf([ollama]), log: () => {}, itemsInput: "ollama", repo: "Owner/repo" });
  const lines = out.text.split("\n");
  assert.equal(lines[0], MARKER);
  assert.match(out.text, /## Video suggestions · Sugestões de vídeos · 2026-12-08/);
  assert.match(out.text, /Items searched · Itens buscados \(1, chosen in Run workflow · escolhidos no Run workflow\): `ollama`/);
  assert.match(out.text, /Quota used · Cota usada: 2 of 48 searches \(search\.list, 100 a day\) and 1 detail call\(s\) \(videos\.list\) · 2 de 48 buscas \(search\.list, 100 por dia\) e 1 consulta\(s\) de detalhes \(videos\.list\)\./);
  assert.ok(lines.includes("Source · Fonte: YouTube (YouTube Data API)"));
  assert.ok(lines.includes("### Ollama (`ollama`)"));
  assert.ok(lines.includes("- [ ] **Como instalar o Ollama no Windows** · Canal Um · https://www.youtube.com/watch?v=ptVideo0001 · https://www.youtube.com/channel/UCaaaaaaaaaaaaaaaaaaaaa1 · pt-BR · 12:34 · 2026-11-28"));
  assert.ok(lines.some((l) => l.includes("watch?v=ptVideo0002") && l.includes("**IA local &#38; grátis**") && l.includes(" · pt? · 1:02:03 · 2026-11-20")), "no declared language: the search language with ?");
  assert.ok(lines.some((l) => l.includes("watch?v=enVideo0001") && l.includes(" · en · 8:00 · ")));
  assert.match(out.text, /https:\/\/github\.com\/Owner\/repo\/blob\/v3\/docs\/PREVIEW\.md#creator-videos/);
  assert.match(out.text, /oEmbed/);
});

test("the comment escapes HTML and Markdown and mentions nobody (R15)", () => {
  const v = fixture("videos-list").items.find((x) => x.id === "enVideo0004");
  const plan = { items: [{ ...ollama, name: "Tool @x <i>" }], publishedAfter: "2026-11-24T00:00:00.000Z", cycle: 6, slot: 0, manual: false };
  const text = commentBody({ now: NOW, plan, stats: { searches: 2, lists: 1, failed: 0, quota: false, stoppedAt: null }, sections: [{ item: plan.items[0], videos: [{ id: v.id, lang: "en", video: v }] }] });
  const body = text.replace(MARKER, "");
  assert.ok(!body.includes("@"), "no @ mention");
  assert.ok(!/<[a-z/!]/i.test(body), "no raw HTML");
  assert.ok(body.includes("&#64;someone &#60;b&#62;Ollama&#60;/b&#62; &#91;click&#93;&#40;https&#58;//example.com&#41; &#35;12"));
  assert.ok(body.includes("&#64;chan&#95;nel"));
  assert.ok(body.includes("### Tool &#64;x &#60;i&#62; (`ollama`)"));
  assert.equal(escapeText("a\nb\r\nc"), "a b c");
  assert.equal(formatDuration(59), "0:59");
  // The standing issue's fixed body holds no API data.
  const issue = issueBody("Owner/repo");
  for (const x of fixture("videos-list").items) assert.ok(!issue.includes(x.id) && !issue.includes(x.snippet.title));
  assert.match(issue, /YouTube Data API/);
  // Both languages carry the oEmbed instruction.
  assert.match(issue, /faça a checagem oEmbed e copie `title`, `creator` e `channel`/);
  assert.match(issue, /run the oEmbed check and copy `title`, `creator` and `channel`/);
  // English first, then the Portuguese translation (github-surfaces R1).
  assert.ok(issue.indexOf("Once a week") < issue.indexOf("Uma vez por semana"));
});

test("the comment stays under GitHub's size limit: whole items are left out with a note, no title is cut (R15a)", () => {
  // Worst case: 100-character titles and channel names made only of characters that become references.
  const nasty = "@#:[]()*_`|~!{}\\+=$^&<>\"'".repeat(4).slice(0, 100);
  const base = fixture("videos-list").items[0];
  const items = many(24);
  const sections = items.map((item, k) => ({
    item,
    videos: [0, 1, 2].map((n) => ({ id: `v${String(k).padStart(2, "0")}x${n}aaaaaaa`.slice(0, 11), lang: "pt", video: { ...base, snippet: { ...base.snippet, title: nasty, channelTitle: nasty } } })),
  }));
  const plan = { items, publishedAfter: "2026-10-20T00:00:00.000Z", cycle: 6, slot: 0, manual: false };
  const text = commentBody({ now: NOW, plan, stats: { searches: 48, lists: 2, failed: 0, quota: false, stoppedAt: null }, sections });
  assert.ok(text.length <= MAX_COMMENT && MAX_COMMENT < 65536, `${text.length} characters`);
  const kept = items.filter((i) => text.includes(`(\`${i.id}\`)\n`));
  assert.ok(kept.length > 0 && kept.length < 24, `${kept.length} items kept`);
  assert.deepEqual(kept, items.slice(0, kept.length), "the items left out are the last ones");
  const left = items.slice(kept.length).map((i) => `\`${i.id}\``).join(", ");
  assert.ok(text.includes(`${24 - kept.length} item(ns) ficaram de fora (${left})`));
  assert.ok(text.includes(`${24 - kept.length} item(s) left out (${left})`));
  // Every line kept carries the whole escaped title and channel.
  const lines = text.split("\n").filter((l) => l.startsWith("- [ ] "));
  assert.equal(lines.length, kept.length * 3);
  for (const l of lines) assert.ok(l.startsWith(`- [ ] **${escapeText(nasty)}** · ${escapeText(nasty)} · `));
  assert.match(text, /oEmbed/);
  // A normal comment is untouched.
  const small = commentBody({ now: NOW, plan: { ...plan, items: items.slice(0, 1) }, stats: { searches: 2, lists: 1, failed: 0, quota: false, stoppedAt: null }, sections: sections.slice(0, 1) });
  assert.doesNotMatch(small, /left out/);
});

test("the cleanup deletes only the robot's marked comments older than 28 days, on every issue with the label (R17)", async () => {
  const at = (days) => new Date(NOW - days * DAY).toISOString();
  const comments = {
    1: [
      { id: 11, user: { login: ROBOT }, body: `${MARKER}\nold`, created_at: at(KEEP_DAYS + 1) },
      { id: 12, user: { login: ROBOT }, body: `${MARKER}\nnew`, created_at: at(KEEP_DAYS - 1) },
      { id: 13, user: { login: "herbert" }, body: `${MARKER}\nquoted by a person`, created_at: at(60) },
      { id: 14, user: { login: ROBOT }, body: "another robot text", created_at: at(60) },
    ],
    2: [{ id: 21, user: { login: ROBOT }, body: `${MARKER}\nclosed issue`, created_at: at(40) }],
  };
  assert.deepEqual(expiredComments(comments[1], NOW).map((c) => c.id), [11]);
  // The cleanup runs every CLEANUP_EVERY_DAYS days (the daily cron of the workflow), so the worst age stays within the
  // 30 days of the Developer Policies (III.E.4.d).
  assert.ok(KEEP_DAYS + CLEANUP_EVERY_DAYS <= 30);
  const crons = [...readFileSync(new URL("../.github/workflows/video-suggestions.yml", import.meta.url), "utf8").matchAll(/cron: "([^"]+)"/g)].map((m) => m[1]);
  assert.equal(CLEANUP_EVERY_DAYS, 1);
  assert.ok(crons.some((c) => /^\d+ \d+ \* \* \*$/.test(c)), "a daily cron runs the cleanup");
  const calls = [];
  const fetchFn = async (url, init = {}) => {
    calls.push({ url, method: init.method || "GET", auth: init.headers?.authorization });
    const u = new URL(url);
    if (init.method === "DELETE") return { ok: true, status: 204, json: async () => null };
    if (u.pathname.endsWith("/issues")) {
      assert.equal(u.searchParams.get("labels"), "videos");
      assert.equal(u.searchParams.get("state"), "all");
      return { ok: true, status: 200, json: async () => [{ number: 1, state: "open" }, { number: 2, state: "closed" }] };
    }
    const n = /issues\/(\d+)\/comments/.exec(u.pathname)[1];
    return { ok: true, status: 200, json: async () => comments[n] };
  };
  const { log, lines } = logs();
  const out = await runCleanup({ token: "gh-test-token", repo: "Owner/repo", fetchFn, now: NOW, log });
  assert.deepEqual(out, { code: 0, deleted: 2 });
  assert.deepEqual(calls.filter((c) => c.method === "DELETE").map((c) => c.url), [
    "https://api.github.com/repos/Owner/repo/issues/comments/11",
    "https://api.github.com/repos/Owner/repo/issues/comments/21",
  ]);
  assert.ok(calls.every((c) => c.auth === "Bearer gh-test-token"));
  assert.match(lines.join("\n"), /apagados \(mais de 28 dias\): 2/);
  const failing = await runCleanup({ token: "t", repo: "Owner/repo", fetchFn: async () => ({ ok: false, status: 502, json: async () => ({}) }), now: NOW, log: () => {} });
  assert.equal(failing.code, 1);
});

test("videoQuery: optional text of 3 to 80 characters on an item, never on a pack (catalog-validation R10)", () => {
  assert.deepEqual(validateVideoQuery(undefined, "item x"), []);
  assert.deepEqual(validateVideoQuery("abc", "item x"), []);
  assert.deepEqual(validateVideoQuery("a".repeat(80), "item x"), []);
  for (const bad of ["ab", "a".repeat(81), " padded", "two\nlines", 42, ""]) assert.equal(validateVideoQuery(bad, "item x").length, 1, JSON.stringify(bad));
  const catalog = read("data/catalog.json");
  catalog.items[0] = { ...catalog.items[0], videoQuery: "ab" };
  catalog.items[1] = { ...catalog.items[1], videoQuery: "termo bom" };
  catalog.packs[0] = { ...catalog.packs[0], videoQuery: "termo" };
  const errors = validateCatalog({ catalog, stats: read("data/stats.json") });
  assert.deepEqual(errors.filter((e) => e.includes("videoQuery")), [
    `item ${catalog.items[0].id}: "videoQuery" é um texto de 3 a 80 caracteres, sem quebra de linha nem espaço nas pontas`,
    `pack ${catalog.packs[0].id}: "videoQuery" vale só para itens`,
  ]);
});

test("videoQuery stays out of the public catalog (catalog-format R4; video-suggestions R7)", () => {
  const catalog = read("data/catalog.json");
  const target = catalog.items[0];
  catalog.items[0] = { ...target, videoQuery: "termo de busca", unpinned: 1 };
  const pub = buildPublicCatalog({ catalog, stats: read("data/stats.json"), config: read("data/config.json"), security: { repos: {} }, review: {} });
  const item = pub.items.find((i) => i.id === target.id);
  assert.ok(item);
  assert.ok(!("videoQuery" in item));
  assert.ok(!("unpinned" in item), "curation only too (catalog-validation R19)");
  assert.ok(pub.items.every((i) => !("videoQuery" in i)));
});
