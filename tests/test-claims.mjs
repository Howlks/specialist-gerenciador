// Author claims (scripts/claims.mjs): the item, the two proofs, recording the claim and the comment
// (docs/specs/operations/author-claim.md R1 to R5). Nothing here calls the network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CLAIM_FILE, COMMENT_MARK, checkClaim, claimComment, claimedItemId, fileProof, issueProof, runPlan, withClaim } from "../scripts/claims.mjs";

const URL_12 = "https://github.com/Howlks/specialist-gerenciador/issues/12";
const item = { id: "superpowers", name: "Superpowers", repo: "obra/superpowers" };
const user = { full_name: "obra/superpowers", owner: { login: "obra", type: "User" }, default_branch: "main" };
const org = { full_name: "anthropics/skills", owner: { login: "anthropics", type: "Organization" }, default_branch: "main" };

test("the item comes from the page address, ?item= or the form field (R1)", () => {
  assert.equal(claimedItemId("### Item do catálogo\n\nhttps://specialistagent.com.br/items/superpowers\n\n### Prova\n\nx"), "superpowers");
  assert.equal(claimedItemId("veja https://specialistagent.com.br/explore?item=claude-mem&lang=en"), "claude-mem");
  assert.equal(claimedItemId("### Item do catálogo\n\n Superpowers \n\n### Prova\n\nArquivo"), "superpowers");
  assert.equal(claimedItemId("### Item do catálogo\n\nnão sei\n"), null);
  // The form's bilingual label (English first).
  assert.equal(claimedItemId("### Catalog item · Item do catálogo\n\nclaude-mem\n\n### Proof · Prova\n\nx"), "claude-mem");
  assert.equal(claimedItemId(""), null);
});

test("the issue proof counts only for a user owner who opened the issue (R2)", () => {
  assert.equal(issueProof({ author: "obra", owner: "obra", ownerType: "User" }), true);
  assert.equal(issueProof({ author: "OBRA", owner: "obra", ownerType: "User" }), true);
  assert.equal(issueProof({ author: "someone", owner: "obra", ownerType: "User" }), false);
  // An organization's repository: a member with the same name as the organization does not count.
  assert.equal(issueProof({ author: "anthropics", owner: "anthropics", ownerType: "Organization" }), false);
  assert.equal(issueProof({ author: "", owner: "obra", ownerType: "User" }), false);
  assert.equal(issueProof({ author: "obra", owner: undefined, ownerType: "User" }), false);
});

test("the file proof needs the exact issue address (R3)", () => {
  assert.equal(fileProof(`claim: ${URL_12}\n`, URL_12), true);
  assert.equal(fileProof(`${URL_12}`, URL_12), true);
  assert.equal(fileProof(`${URL_12}3`, URL_12), false);
  assert.equal(fileProof("https://github.com/Howlks/specialist-gerenciador/issues/1", URL_12), false);
  assert.equal(fileProof(null, URL_12), false);
});

test("checkClaim: the issue proof, the file proof, and what is missing (R2, R3)", () => {
  const issue = { author: "obra", url: URL_12 };
  assert.deepEqual(checkClaim({ item, issue, repoInfo: user, claimText: null }), { ok: true, proof: "issue", problem: null });
  assert.deepEqual(checkClaim({ item, issue: { author: "helper", url: URL_12 }, repoInfo: user, claimText: URL_12 }), { ok: true, proof: "file", problem: null });
  assert.deepEqual(checkClaim({ item, issue: { author: "helper", url: URL_12 }, repoInfo: user, claimText: null }), { ok: false, proof: null, problem: "proof" });
  const orgItem = { id: "anthropic-skills", name: "Skills", repo: "anthropics/skills" };
  assert.deepEqual(checkClaim({ item: orgItem, issue: { author: "anthropics", url: URL_12 }, repoInfo: org, claimText: null }), { ok: false, proof: null, problem: "proof-org" });
  assert.deepEqual(checkClaim({ item: orgItem, issue: { author: "anthropics", url: URL_12 }, repoInfo: org, claimText: URL_12 }), { ok: true, proof: "file", problem: null });
  assert.deepEqual(checkClaim({ item: null, issue, repoInfo: null, claimText: null }), { ok: false, proof: null, problem: "item" });
  assert.deepEqual(checkClaim({ item, issue, repoInfo: null, claimText: null }), { ok: false, proof: null, problem: "repo" });
  // The catalog may differ from the API only in case.
  assert.deepEqual(checkClaim({ item: { ...item, repo: "Obra/SuperPowers" }, issue, repoInfo: user, claimText: null }), { ok: true, proof: "issue", problem: null });
});

test("a transferred or renamed repository is refused, whatever the proof (R2, R3)", () => {
  // GitHub redirects obra/superpowers to its new owner: the old owner must not pass, nor a file on the new repository.
  const moved = { full_name: "carol/superpowers", owner: { login: "carol", type: "User" }, default_branch: "main" };
  for (const author of ["obra", "carol"]) {
    assert.deepEqual(checkClaim({ item, issue: { author, url: URL_12 }, repoInfo: moved, claimText: URL_12 }), { ok: false, proof: null, problem: "moved" });
  }
  const renamed = { ...user, full_name: "obra/superpowers-v2" };
  assert.deepEqual(checkClaim({ item, issue: { author: "obra", url: URL_12 }, repoInfo: renamed, claimText: null }), { ok: false, proof: null, problem: "moved" });
  const text = claimComment({ ok: false, proof: null, problem: "moved" }, { item, issue: { author: "obra", url: URL_12 }, recorded: "failed" });
  assert.match(text, /renamed or moved to another owner/);
  assert.match(text, /mudou de nome ou de dono/);
  assert.match(text, /Nothing was saved in the catalog/);
});

test("runPlan: a pull request or an issue without claim is skipped; it records only with --record and aprovado (R10)", () => {
  assert.deepEqual(runPlan({ isPullRequest: true, labels: ["claim", "aprovado"], record: true }), { skip: true, record: false, approved: false });
  assert.deepEqual(runPlan({ isPullRequest: false, labels: [{ name: "bug" }], record: true }), { skip: true, record: false, approved: false });
  // Run workflow always passes --record: without aprovado nothing is written.
  assert.deepEqual(runPlan({ isPullRequest: false, labels: [{ name: "claim" }], record: true }), { skip: false, record: false, approved: false });
  assert.deepEqual(runPlan({ isPullRequest: false, labels: [{ name: "claim" }, { name: "aprovado" }], record: false }), { skip: false, record: false, approved: true });
  assert.deepEqual(runPlan({ isPullRequest: false, labels: ["claim", "aprovado"], record: true }), { skip: false, record: true, approved: true });
  // The renamed label counts the same (github-surfaces R3).
  assert.deepEqual(runPlan({ isPullRequest: false, labels: [{ name: "claim" }, { name: "approved" }], record: true }), { skip: false, record: true, approved: true });
  assert.deepEqual(runPlan({ isPullRequest: false, labels: ["claim", "in-review"], record: true }), { skip: false, record: false, approved: false });
});

test("withClaim records a new claim, keeps the same login and refuses another one (R5)", () => {
  const catalogo = { itens: [{ id: "a", name: "A" }, { id: "b", name: "B", claim: { login: "first", since: "2026-11-01" } }] };
  const fresh = withClaim(catalogo, "a", "obra", "2026-12-05");
  assert.equal(fresh.status, "recorded");
  assert.deepEqual(fresh.catalogo.itens[0], { id: "a", name: "A", claim: { login: "obra", since: "2026-12-05" } });
  assert.equal(catalogo.itens[0].claim, undefined, "the input is not changed");
  assert.equal(withClaim(catalogo, "b", "FIRST", "2026-12-05").status, "same");
  const other = withClaim(catalogo, "b", "obra", "2026-12-05");
  assert.equal(other.status, "other");
  assert.equal(other.catalogo, catalogo);
  assert.equal(withClaim(catalogo, "zzz", "obra", "2026-12-05").status, "missing");
});

test("the comment is in English and then Portuguese and never says safe (R4, R5)", () => {
  const issue = { author: "obra", url: URL_12 };
  const passed = claimComment({ ok: true, proof: "issue" }, { item, issue });
  assert.match(passed, /A prova passou: @obra é o dono de `obra\/superpowers`/);
  assert.match(passed, /The proof passed: @obra owns/);
  assert.match(passed, /curadoria revisa o pedido/);
  assert.ok(passed.startsWith(`${COMMENT_MARK}\n`), "the hidden mark finds the comment to update");
  // An issue that already has aprovado does not say curation will review it.
  const later = claimComment({ ok: true, proof: "issue" }, { item, issue, approved: true });
  assert.doesNotMatch(later, /reviews the claim before approving|revisa o pedido antes/);
  const approved = claimComment({ ok: true, proof: "file" }, { item, issue, recorded: "recorded" });
  assert.match(approved, /\*\*Superpowers\*\* agora é mantido por @obra/);
  assert.match(approved, /"Reviewed by the author" mark shows once curation merges/);
  const missing = claimComment({ ok: false, proof: null, problem: "proof-org" }, { item, issue, recorded: "failed" });
  assert.ok(missing.includes(CLAIM_FILE));
  assert.match(missing, /Nada foi gravado no catálogo/);
  assert.match(missing, /Nothing was saved in the catalog/);
  for (const text of [passed, approved, missing, claimComment({ ok: false, problem: "item" }, { issue })]) {
    assert.doesNotMatch(text, /\bsegur[oa]\b|\bsafe\b|\bsecure\b/i);
    assert.match(text, /\n---\n/);
    // English first, the Portuguese translation after the rule.
    const [en, pt] = text.split("\n---\n");
    assert.match(en, /\b(the|The|this|This|I|Curation|Nothing)\b/);
    assert.doesNotMatch(en, /\b(não|prova|curadoria|Nada)\b/);
    assert.match(pt, /\b(prova|curadoria|Nada|Não)\b/);
  }
});

test("the build validation refuses a broken claim, with the field named (R6)", async () => {
  const { validateClaim } = await import("../scripts/validate.mjs");
  assert.deepEqual(validateClaim({ id: "a" }, "item a"), []);
  assert.deepEqual(validateClaim({ id: "a", claim: { login: "obra", since: "2026-12-01", reviewedAt: "2026-12-05" } }, "item a"), []);
  const errors = validateClaim({ id: "a", claim: { login: "-x", since: "ontem", stars: 1 } }, "item a");
  assert.equal(errors.length, 3);
  assert.match(errors[0], /^item a: "claim\.login"/);
  assert.match(errors[1], /^item a: "claim\.since"/);
  assert.match(errors[2], /^item a: "claim\.stars" não existe$/);
});
