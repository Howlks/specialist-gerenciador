// The Discord notices (docs/specs/operations/discord-notifications.md R1 to R8), with a fake fetch: no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { MAX_LINES, feedIssues, newsletterMessage, releaseMessage, send, showcaseMessage } from "../scripts/discord.mjs";

const HOOK = "https://discord.com/api/webhooks/123/not-a-real-one";
const SITE = "https://example.test/";
const pack = (number, login = "ana") => ({ number, title: `Buy now @everyone ${number}`, author: { login, avatar: "" }, url: `https://github.com/o/r/issues/${number}`, createdAt: "", items: ["one"] });
const profile = (number) => ({ number, author: { login: "bia", avatar: "" }, url: `https://github.com/o/r/issues/${number}`, createdAt: "", task: "web", code: "SAP-abc", worked: { yes: 0, no: 0 } });
const feed = (...weeks) =>
  `<?xml version="1.0"?>\n<rss version="2.0">\n <channel>\n  <title>x</title>\n${weeks.map((w) => `  <item>\n   <title>Week &amp; ${w}</title>\n   <link>https://example.test/newsletter/${w}</link>\n   <guid isPermaLink="false">newsletter:${w}</guid>\n  </item>\n`).join("")} </channel>\n</rss>`;

test("an approved pack and profile: the login and links, never the title of the issue (R2, R5)", () => {
  const text = showcaseMessage({ packs: [pack(1)], profiles: [] }, { packs: [pack(2), pack(1)], profiles: [profile(3)] }, SITE);
  assert.match(text, /ana · <https:\/\/github\.com\/o\/r\/issues\/2>/);
  assert.match(text, /bia · <https:\/\/github\.com\/o\/r\/issues\/3>/);
  assert.doesNotMatch(text, /issues\/1>|Buy now|@/);
  assert.match(text, /https:\/\/example\.test\/community$/);
});

test("nothing new, a pack that left or an author GitHub would not have: no message (R5, R7)", () => {
  const now = { packs: [pack(1)], profiles: [] };
  assert.equal(showcaseMessage(now, now, SITE), "");
  assert.equal(showcaseMessage(now, { packs: [], profiles: [] }, SITE), "");
  assert.equal(showcaseMessage({}, { packs: [pack(5, "@everyone")] }, SITE), "");
});

test("many at once stay in one message under Discord's limit (R7)", () => {
  const text = showcaseMessage({}, { packs: Array.from({ length: 30 }, (_, i) => pack(i + 1)) }, SITE);
  assert.equal(text.split("\n").length, MAX_LINES + 3);
  assert.match(text, /\n\+22\n/);
  assert.ok(text.length < 2000);
});

test("a new version: the number and the Release link; a tag out of shape says nothing (R3, R5)", () => {
  assert.match(releaseMessage("v3.2.0", "o/r"), /Specialist Agent 3\.2\.0[\s\S]*https:\/\/github\.com\/o\/r\/releases\/tag\/v3\.2\.0$/);
  assert.equal(releaseMessage("v3.2.0 @here", "o/r"), "");
  assert.equal(releaseMessage("v3.2.0", undefined), "");
});

test("a newsletter: only what the published site did not have (R4, R7)", () => {
  const text = newsletterMessage(feed("2026-W50"), feed("2026-W51", "2026-W50"));
  assert.match(text, /Week & 2026-W51\nhttps:\/\/example\.test\/newsletter\/2026-W51$/);
  assert.doesNotMatch(text, /W50/);
  assert.match(newsletterMessage(feed(), feed("2026-W50")), /W50/);
  assert.equal(newsletterMessage(feed("2026-W50"), feed("2026-W50")), "");
  assert.equal(newsletterMessage("", feed("2026-W50")), "", "without the feed before, old issues are not news");
  assert.equal(feedIssues("<html></html>"), null);
});

test("without the secret, with nothing to say or with another address, the network is not touched (R1, R7)", async () => {
  const f = () => assert.fail("no call");
  assert.match(await send("hi", { f }), /off/);
  assert.match(await send("", { webhook: HOOK, f }), /Nothing new/);
  const said = await send("hi", { webhook: "https://evil.test/api/webhooks/1/secret-part", f });
  assert.match(said, /^::warning::/);
  assert.doesNotMatch(said, /evil|secret-part/);
});

test("the message mentions nobody (R6)", async () => {
  let sent;
  const said = await send("hi", { webhook: HOOK, f: async (url, init) => ((sent = { url, ...init }), { ok: true, status: 204 }) });
  assert.equal(said, "Discord was told.");
  assert.equal(sent.url, HOOK);
  assert.deepEqual(JSON.parse(sent.body), { content: "hi", allowed_mentions: { parse: [] } });
});

test("a Discord failure is a warning without the address (R1, R8)", async () => {
  for (const f of [async () => ({ ok: false, status: 404 }), async () => { throw new Error(`failed ${HOOK}`); }]) {
    const said = await send("hi", { webhook: HOOK, f });
    assert.match(said, /^::warning::/);
    assert.doesNotMatch(said, /webhooks|not-a-real-one/);
  }
});

test("the command ends with 0 without the secret and with a ref that does not exist (R1, R8)", () => {
  const script = fileURLToPath(new URL("../scripts/discord.mjs", import.meta.url));
  const env = { ...process.env, SA_DISCORD_WEBHOOK: "" };
  for (const args of [["release", "v1.0.0"], ["showcase", "no-such-ref"], ["newsletter", "no-file", "no-file"], []]) {
    const r = spawnSync(process.execPath, [script, ...args], { env, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Discord is off/);
  }
});
