// The answer to a submission (docs/specs/operations/github-surfaces.md R11). Nothing here calls GitHub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { KINDS, MARKER, answer, receivedText, submissionKind } from "../scripts/received.mjs";

const FORMS = { pack: "pack", profile: "profile", tip: "tip", social: "social-link" };
const issue = (kind, more = {}) => ({ state: "open", user: { type: "User" }, labels: [{ name: kind }], body: `### ${KINDS[kind].field}\r\n\r\n@someone <b>x</b>\r\n`, ...more });

test("each kind is found by its label and by a required field of its form", () => {
  assert.deepEqual(Object.keys(KINDS), Object.keys(FORMS));
  for (const [kind, file] of Object.entries(FORMS)) {
    const form = readFileSync(new URL(`../.github/ISSUE_TEMPLATE/${file}.yml`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
    assert.match(form, new RegExp(`^labels: \\[${kind}\\]$`, "m"));
    const field = form.split(/\n {2}- type: /).find((f) => f.includes(`label: "${KINDS[kind].field}"`));
    assert.match(field ?? "", /required: true/, `${kind}: the field is in the form and required`);
    assert.equal(submissionKind(issue(kind)), kind);
  }
});

test("no comment on what is not a submission that waits for a review", () => {
  for (const [why, i] of Object.entries({
    "no form": issue("pack", { body: "Pack ideas for the team" }),
    "no body": issue("tip", { body: null }),
    "the form of another kind": issue("pack", { body: issue("tip").body }),
    "another label": issue("tip", { labels: [{ name: "bug" }] }),
    "a removal request, which has an address too": issue("social", { labels: [{ name: "link-removal" }, { name: "social" }] }),
    approved: issue("pack", { labels: [{ name: "pack" }, { name: "aprovado" }] }),
    closed: issue("pack", { state: "closed" }),
    "a pull request": issue("pack", { pull_request: {} }),
    "a robot": issue("pack", { user: { type: "Bot" } }),
    nothing: null,
  })) assert.equal(submissionKind(i), null, why);
});

test("the text: English, then Portuguese; review, change and take back; no date, no word of the issue, no mention", () => {
  for (const kind of Object.values(KINDS)) {
    const text = receivedText(kind);
    assert.ok(text.startsWith(`${MARKER}\n`));
    const [en, pt] = text.split("\n---\n");
    assert.match(en, new RegExp(`Your ${kind.en} arrived\\. A person reviews it before anything is published\\.`));
    assert.match(en, /To change it, edit this issue\.\n- To take it back, close this issue\./);
    assert.match(pt, new RegExp(`${kind.pt} chegou\\. Uma pessoa analisa antes de qualquer publicação\\.`));
    assert.match(pt, /Para mudar, edite esta issue\.\n- Para retirar, feche esta issue\./);
    assert.doesNotMatch(text, /@|\d|\bday|\bweek|\bhour|\bdia|semana|\bhora|undefined/i);
  }
});

test("one comment for each issue: made once, then the same one is updated; nobody else's is touched", async () => {
  const comments = [{ id: 1, user: { login: "someone" }, body: `${MARKER}\nfake` }];
  const gh = {
    issue: async (n) => issue("tip", n === 9 ? { body: "x" } : {}),
    comments: async () => comments,
    comment: async (n, body) => comments.push({ id: 2, user: { login: "github-actions[bot]" }, body }),
    updateComment: async (id, body) => (comments.find((c) => c.id === id).body = body),
  };
  assert.equal(await answer(gh, 5), "created");
  assert.equal(await answer(gh, 5), "edited");
  assert.deepEqual(comments.map((c) => c.body), [`${MARKER}\nfake`, receivedText(KINDS.tip)]);
  assert.equal(await answer(gh, 9), null);
  assert.equal(comments.length, 2);
});
