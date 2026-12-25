// Social links: reading the approved issues and removal requests, and the daily check of the pages (scripts/social.mjs).
// docs/specs/operations/social-links.md R1 to R9
//   node --test tests/test-social.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AUTHOR_HEADING, LINK_HEADING, TITLE_HEADING, buildSocial, checkAddress, checkLinks, linkState } from "../scripts/social.mjs";
import { ABOUT_HEADING } from "../scripts/tips.mjs";

const ROOT = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), "utf8").replace(/\r\n/g, "\n");
const known = (id) => ["ollama", "superpowers"].includes(id);
const YT = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const body = ({ about = "item:ollama", link = YT, title = "Ollama in ten minutes", author = "Some Channel" } = {}) =>
  `### ${ABOUT_HEADING}\n\n${about}\n\n### ${LINK_HEADING}\n\n${link}\n\n### ${TITLE_HEADING}\n\n${title}\n\n### ${AUTHOR_HEADING}\n\n${author}\n\n### Link rules · Regras do link\n\n- [X] ok\n`;
const issue = (number, fields = {}, extra = {}) => ({
  number,
  body: body(fields),
  rotulos: ["social", "approved"],
  aprovacao: { em: "2026-12-01T10:00:00Z", por: "curadora" },
  edicoes: [],
  ...extra,
});

test("an approved suggestion becomes a link with the short address and no tracking (R3, R5)", () => {
  const got = buildSocial([issue(7, { link: "https://youtu.be/dQw4w9WgXcQ?si=abc&utm_source=x" })], known);
  assert.deepEqual(got, { version: 1, links: [{ number: 7, item: "ollama", url: YT, title: "Ollama in ten minutes", author: "Some Channel", failingSince: "", dead: false }] });
});

test("left out: other site, unknown item, no title, wrong label, pull request, edited after the approval (R3 to R5)", () => {
  const cases = [
    issue(1, { link: "https://evil.example/watch?v=dQw4w9WgXcQ" }),
    issue(2, { about: "item:gone" }),
    issue(3, { title: "_No response_" }),
    issue(4, {}, { rotulos: ["tip", "approved"] }),
    issue(5, {}, { pull_request: {} }),
    issue(6, {}, { edicoes: [{ em: "2026-12-02T00:00:00Z", por: "intruder" }] }),
    issue(8, {}, { aprovacao: null }),
    issue(9, { link: "https://x.com/someone/status/1234567890?s=20" }),
  ];
  assert.deepEqual(buildSocial(cases, known).links.map((l) => [l.number, l.url]), [[9, "https://x.com/someone/status/1234567890"]]);
});

test("an approved removal request blocks the address on every item; a pending one does not (R9)", () => {
  const all = [issue(1), issue(2, { about: "item:superpowers" }), issue(3, { link: "https://dev.to/someone/a-good-post" })];
  const removal = (extra) => ({ ...issue(20, { link: "https://youtu.be/dQw4w9WgXcQ" }), rotulos: ["link-removal", "approved"], ...extra });
  assert.deepEqual(buildSocial([...all, removal()], known).links.map((l) => l.number), [3]);
  assert.deepEqual(buildSocial([...all, removal({ aprovacao: null })], known).links.map((l) => l.number), [3, 2, 1]);
});

test("the page check: where it asks, and what counts as gone (R6)", async () => {
  assert.equal(checkAddress(YT), `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(YT)}`);
  assert.equal(checkAddress("https://dev.to/a/some-post"), "https://dev.to/a/some-post");
  const answer = (status) => async () => new Response("", { status });
  assert.equal(await linkState(YT, answer(200)), "ok");
  assert.equal(await linkState(YT, answer(404)), "dead");
  assert.equal(await linkState(YT, answer(400)), "dead");
  assert.equal(await linkState("https://dev.to/a/some-post", answer(410)), "dead");
  // A refusal, a limit, an outage or a bad request on a page proves nothing.
  for (const s of [401, 403, 429, 500, 503]) assert.equal(await linkState(YT, answer(s)), "unknown");
  assert.equal(await linkState("https://dev.to/a/some-post", answer(400)), "unknown");
  assert.equal(await linkState(YT, async () => { throw new Error("offline"); }), "unknown");
});

test("hidden only after two different days without the page, and back when it answers (R7)", async () => {
  const gone = async () => new Response("", { status: 404 });
  const { links } = buildSocial([issue(7)], known);
  const day1 = await checkLinks(links, { f: gone, today: "2026-12-10" });
  assert.deepEqual([day1[0].failingSince, day1[0].dead], ["2026-12-10", false]);
  assert.equal((await checkLinks(day1, { f: gone, today: "2026-12-10" }))[0].dead, false, "a second run on the same day");
  const day2 = await checkLinks(day1, { f: gone, today: "2026-12-11" });
  assert.deepEqual([day2[0].failingSince, day2[0].dead], ["2026-12-10", true]);
  // The state survives the next rebuild from the issues, and an unknown answer changes nothing.
  const rebuilt = buildSocial([issue(7)], known, { version: 1, links: day2 }).links;
  assert.equal(rebuilt[0].dead, true);
  assert.deepEqual(await checkLinks(rebuilt, { f: async () => new Response("", { status: 429 }), today: "2026-12-12" }), rebuilt);
  const back = await checkLinks(rebuilt, { f: async () => new Response("{}"), today: "2026-12-12" });
  assert.deepEqual([back[0].failingSince, back[0].dead], ["", false]);
});

test("the forms carry the headings the reader looks for; data/social.json is valid and on (R1, R9, R10)", () => {
  const form = read(".github/ISSUE_TEMPLATE/social-link.yml");
  for (const h of [ABOUT_HEADING, LINK_HEADING, TITLE_HEADING, AUTHOR_HEADING]) assert.ok(form.includes(`label: "${h}"`), h);
  assert.match(form, /^labels: \[social\]$/m);
  const removal = read(".github/ISSUE_TEMPLATE/link-removal.yml");
  assert.ok(removal.includes(`label: "${LINK_HEADING}"`));
  assert.match(removal, /^labels: \[link-removal\]$/m);
  const data = JSON.parse(read("data/social.json"));
  assert.equal(data.version, 1);
  assert.ok(Array.isArray(data.links));
  assert.equal(JSON.parse(read("data/config.json")).community.social, true);
});
