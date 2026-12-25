// The community path end to end, without GitHub: each link the site, the core or the terminal opens fills in a form of
// .github/ISSUE_TEMPLATE, the issue body GitHub writes from that form goes to the robot that reads it, and the robot
// accepts it. A renamed field, heading or option breaks here before it breaks for a person.
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as site from "../apps/web/src/features/community/submit.ts";
import { encodeSetup, encodeProfile, decodeProfile } from "../packages/core/src/codes.ts";
import { sendTipUrl } from "../packages/core/src/community-tips.ts";
import { suggestLinkUrl, removeLinkUrl } from "../packages/core/src/social-links.ts";
import { suggestProjectUrl } from "../packages/core/src/skill-text.ts";
import { buildCommunity } from "../scripts/community.mjs";
import { claimedItemId } from "../scripts/claims.mjs";
import { repositoryField } from "../scripts/propose.mjs";
import { githubAddress } from "../scripts/security-read.mjs";
import { buildSocial, removedUrls } from "../scripts/social.mjs";
import { buildTips } from "../scripts/tips.mjs";

const ROOT = new URL("../", import.meta.url);
const REPO = "Howlks/specialist-gerenciador";
const SITE = "https://specialistagent.com.br";
const catalog = JSON.parse(readFileSync(new URL("data/catalog.json", ROOT), "utf8"));
const exists = (id) => catalog.items.some((m) => m.id === id);
const [first, second] = catalog.items.filter((m) => m.kind === "skill" || m.kind === "mcp");

const unquote = (s) => s.trim().replace(/^"(.*)"$/, "$1");

/** The fields of a form, in order: { type, id, label, required, options }. The forms are flat, so lines are enough. */
function formFields(name) {
  const text = readFileSync(new URL(`.github/ISSUE_TEMPLATE/${name}`, ROOT), "utf8").replace(/\r\n/g, "\n");
  return text.split(/^  - type: /m).slice(1).map((block) => ({
    type: block.split("\n")[0].trim(),
    id: block.match(/^    id: (\S+)/m)?.[1],
    label: unquote(block.match(/^      label: (.+)$/m)?.[1] ?? ""),
    required: /^      required: true/m.test(block),
    options: [...block.matchAll(/^        - (?:label: )?(.+)$/gm)].map((m) => unquote(m[1])),
  })).filter((f) => f.type !== "markdown");
}

/**
 * What GitHub does with a form link: `template` picks the form, `title` the title and any other name a field by its id.
 * `typed` is what the person adds. The body has one "### <label>" per field, "_No response_" for an empty one.
 */
function sendForm(address, typed = {}) {
  const url = new URL(address);
  assert.equal(url.origin + url.pathname, `https://github.com/${REPO}/issues/new`);
  assert.ok(address.length < 8000, "GitHub refuses an address this long");
  const { template, title = "", ...filled } = Object.fromEntries(url.searchParams);
  const fields = formFields(template);
  const textFields = fields.filter((f) => f.type !== "checkboxes");
  for (const id of [...Object.keys(filled), ...Object.keys(typed)]) assert.ok(textFields.some((f) => f.id === id), `${template} has no field "${id}"`);
  const values = { ...filled, ...typed };
  const body = fields.map((f) => {
    if (f.type === "checkboxes") return `### ${f.label}\n\n${f.options.map((o) => `- [x] ${o}`).join("\n")}`;
    const value = values[f.id];
    if (f.type === "dropdown" && value) assert.ok(f.options.includes(value), `${template} ${f.id}: "${value}" is not an option`);
    assert.ok(value || !f.required, `${template}: "${f.id}" is required and nothing fills it`);
    return `### ${f.label}\n\n${value || "_No response_"}`;
  }).join("\n\n");
  return { template, title, body, filled };
}

/** The issue as the robots get it: approved, not edited since. */
const issue = (sent, label, number = 7) => ({
  number,
  title: sent.title,
  body: sent.body,
  html_url: `https://github.com/${REPO}/issues/${number}`,
  created_at: "2026-12-20T10:00:00Z",
  user: { login: "someone", avatar_url: "https://avatars.githubusercontent.com/u/1" },
  rotulos: [label, "approved"],
});

test("suggest a project: the address reaches the robot, from the site and from a new skill", () => {
  const typed = { repositorio: "https://github.com/obra/superpowers", motivo: "Plans before coding.", uso: "Common use · Uso comum" };
  assert.equal(githubAddress(repositoryField(sendForm(site.suggestProjectUrl(REPO), typed).body)).repo, "obra/superpowers");
  const { motivo, ...rest } = typed;
  const fromSkill = sendForm(suggestProjectUrl(REPO, { name: "review-pdf", description: "Reviews a PDF. Use when asked to check one." }), rest);
  assert.ok(fromSkill.filled.motivo);
  assert.equal(githubAddress(repositoryField(fromSkill.body)).repo, "obra/superpowers");
});

test("send a pack: the code and the title give the showcase card, also with the title left as it came", () => {
  const code = encodeSetup([first.id, second.id]);
  const sent = sendForm(site.submitPackUrl(REPO, code, [first.name, second.name]), { objetivo: "What I use every day." });
  const cards = (title) => buildCommunity([issue({ ...sent, title }, "pack")], exists).packs.map((p) => [p.title, p.items]);
  assert.deepEqual(cards(sent.title), [[`${first.name}, ${second.name}`, [first.id, second.id]]]);
  assert.deepEqual(cards("Pack: My setup"), [["My setup", [first.id, second.id]]]);
});

test("send a profile: code, purpose and each task come filled in and are accepted", () => {
  const profile = { version: 1, id: "my-work", name: "Meu trabalho", note: "Para o dia a dia · com acento", keywords: ["work"], categories: [], enabled: [first.id], stashed: [second.id] };
  for (const task of ["web", "video", "games", "data", "writing", "other"]) {
    const sent = sendForm(site.submitProfileUrl(REPO, { code: encodeProfile(profile), name: profile.name, note: profile.note, task }));
    const [got] = buildCommunity([issue(sent, "profile")], exists).profiles;
    assert.equal(got?.task, task);
    assert.deepEqual(decodeProfile(got.code).enabled, [first.id]);
  }
});

test("claim an item: from its page, in either language, or by hand", () => {
  assert.equal(claimedItemId(sendForm(site.claimItemUrl(REPO, SITE, first.id, first.name), { prova: "I own the repository · Sou o dono do repositório" }).body), first.id);
  const proof = "I created the file .github/specialist-agent-claim · Criei o arquivo .github/specialist-agent-claim";
  for (const item of [`${SITE}/pt/items/${first.id}`, first.id]) assert.equal(claimedItemId(sendForm(site.claimFormUrl(REPO), { item, prova: proof }).body), first.id, item);
});

test("send a tip: about the item, with the text of the person", () => {
  const sent = sendForm(sendTipUrl(REPO, "item", first.id), { tip: "Ask for the plan before the code." });
  assert.deepEqual(buildTips([issue(sent, "tip")], exists).tips.map((t) => [t.about.id, t.text]), [[first.id, "Ask for the plan before the code."]]);
});

test("suggest a link and ask for its removal", () => {
  const link = "https://www.youtube.com/watch?v=Bu4hShtK7o8";
  const sent = sendForm(suggestLinkUrl(REPO, first.id), { link, title: "How I use it", author: "Someone" });
  const suggested = issue(sent, "social");
  const [got] = buildSocial([suggested], exists).links;
  assert.deepEqual([got?.item, got?.title, got?.author], [first.id, "How I use it", "Someone"]);
  const removal = issue(sendForm(removeLinkUrl(REPO, got.url)), "link-removal", 8);
  assert.deepEqual([...removedUrls([removal])], [got.url]);
  assert.deepEqual(buildSocial([suggested, removal], exists).links, []);
});

test("suggest a product: the needs of the page, no affiliate field, and it says that it adds nothing by itself", () => {
  const { needs } = JSON.parse(readFileSync(new URL("data/affiliates.json", ROOT), "utf8"));
  const fields = formFields("suggest-product.yml");
  assert.deepEqual(fields.find((f) => f.id === "need").options, [...needs.map((n) => `${n.name.en} · ${n.name.pt}`), "Something else · Outra coisa"]);
  assert.ok(!fields.some((f) => /affiliate|commission/i.test(f.id)));
  assert.match(fields.find((f) => f.id === "rules").options[0], /no affiliate link by itself.*nem link de afiliado sozinha/);
});

test("the forms people read (no robot): the filled fields exist", () => {
  const report = { problema: "Other · Outro", detalhes: "The channel moved." };
  assert.equal(sendForm(site.creatorFixUrl(REPO, SITE, "Someone", "/creators/someone"), report).filled.pagina, `${SITE}/creators/someone`);
  const course = { curso: "https://example.com/course", titulo: "A course", idioma: "English · Inglês" };
  assert.ok(sendForm(site.creatorCourseUrl(REPO, "Someone", "https://www.youtube.com/@someone"), course).filled.canal);
  sendForm(site.creatorCourseFormUrl(REPO), { ...course, canal: "https://www.youtube.com/@someone" });
  sendForm(site.suggestVideoUrl(REPO), { video: "https://www.youtube.com/watch?v=Bu4hShtK7o8", item: first.id, language: "English · Inglês", owner: "Mine · Meu" });
  sendForm(site.suggestProductUrl(REPO), { product: "Runpod", page: "https://www.runpod.io", need: "Cloud GPU · Placa de vídeo na nuvem", why: "Rents a GPU by the hour.", drawback: "It charges while it is on.", relation: "I use it or know it · Eu uso ou conheço" });
  sendForm(site.bugUrl(REPO), { onde: "Terminal (npx specialist-agent)", oque: "It stops.", sistema: "Windows" });
});
