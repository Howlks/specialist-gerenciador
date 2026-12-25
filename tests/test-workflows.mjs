// The GitHub Actions workflows, read as text: gates, pinned actions, permissions, concurrency, bot pushes and secrets.
// docs/specs/operations/gates-and-secrets.md (R1 to R4, R17 to R19, R24 to R27), community-showcase.md (R12 to R18),
// author-claim.md (R10 to R12), catalog-changes-feed.md (R8), numbers-dashboard.md (R8), weekly-newsletter.md (R8, R13)
// and method-gates.md (R18, R23, R23a).
// Nothing here runs a workflow: the files are parsed with a small reader for the subset of YAML they use.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { NEEDED } from "../scripts/ship.mjs";

const DIR = new URL("../.github/workflows/", import.meta.url);
const GATE = "vars.SA_AUTOMACAO == 'ligada'";
// Triggers that start a run with nobody asking: these need the gate (R1, R2).
const AUTOMATIC = new Set(["push", "schedule", "issues", "issue_comment", "workflow_run", "release", "pull_request_target", "discussion"]);
// R19: "Code security" is gated by the repository being public, not by SA_AUTOMACAO.
const OTHER_GATES = { "codigo.yml": "github.event.repository.visibility == 'public'" };
// R25: the release does not retry; after its pull it checks the tested commit again and stops otherwise.
const NO_RETRY = new Set(["lancar-versao.yml"]);
// R1: the workflows whose automatic runs wait for SA_AUTOMACAO.
const GATED = ["atualizar-catalogo.yml", "claims.yml", "comunidade.yml", "descobrir-projetos.yml", "ecosystem-report.yml", "health.yml", "journeys.yml", "labels.yml", "lancar-versao.yml", "newsletter.yml", "numbers.yml", "propor-projeto.yml", "publicar-site.yml", "seguranca.yml", "social-links.yml", "submission-received.yml", "tips.yml", "video-suggestions.yml"];
// R4a: the named jobs that write on their own without the gate. The cleanup of "Suggest videos" only deletes the
// robot's own comments older than 28 days (YouTube API data is kept at most 30 days) and writes nothing to the repository.
// method-gates R23: the robot watch only writes the issue of a failing workflow, and must see a failure with the gate off.
const UNGATED = { "video-suggestions.yml": ["cleanup"], "robot-watch.yml": ["watch"] };

const indentOf = (line) => line.length - line.trimStart().length;
const unquote = (s) => s.trim().replace(/^(["'])(.*)\1$/, "$2");
const list = (s) => {
  const v = s.trim();
  return v.startsWith("[") ? v.slice(1, -1).split(",").map(unquote).filter(Boolean) : v ? [unquote(v)] : [];
};

// The lines under `key:` at `indent`, until the next line at that indent or less.
function section(lines, start, indent) {
  const out = [];
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i];
    if (l.trim() && !l.trim().startsWith("#") && indentOf(l) <= indent) break;
    out.push(l);
  }
  return out;
}

// The direct `key: value` children of a block, with their sub-lines.
function children(lines) {
  const real = lines.filter((l) => l.trim() && !l.trim().startsWith("#"));
  if (!real.length) return {};
  const indent = Math.min(...real.map(indentOf));
  const out = {};
  lines.forEach((l, i) => {
    const m = indentOf(l) === indent && /^\s*([\w-]+):(.*)$/.exec(l);
    if (m) out[m[1]] = { value: m[2].replace(/\s+#.*$/, "").trim(), lines: section(lines, i, indent) };
  });
  return out;
}

// Every `run:` script, with its block lines, and every `uses:` with its comment.
function runs(lines) {
  const out = [];
  lines.forEach((l, i) => {
    const m = /^(\s*)(?:- )?run:\s*(.*)$/.exec(l);
    if (!m) return;
    const keyIndent = m[1].length + (l.trimStart().startsWith("- ") ? 2 : 0);
    out.push(/^[|>]/.test(m[2]) ? section(lines, i, keyIndent).join("\n") : m[2]);
  });
  return out;
}

function load(file) {
  // A Windows checkout brings the files with CRLF; the rules below are written for LF.
  const text = readFileSync(new URL(file, DIR), "utf8").replace(/\r\n/g, "\n");
  const lines = text.split("\n");
  const top = children(lines);
  const on = top.on ?? top['"on"'];
  const triggers = on.value ? list(on.value) : Object.keys(children(on.lines));
  const jobs = {};
  for (const [name, job] of Object.entries(children(top.jobs?.lines ?? []))) {
    const keys = children(job.lines);
    const perms = keys.permissions ? children(keys.permissions.lines) : null;
    jobs[name] = {
      name: unquote(keys.name?.value ?? ""),
      if: keys.if ? keys.if.value : "",
      needs: keys.needs ? list(keys.needs.value) : [],
      permissions: perms && Object.fromEntries(Object.entries(perms).map(([k, v]) => [k, v.value])),
      uses: keys.uses?.value ?? "",
      environment: keys.environment?.value ?? "",
      timeout: keys["timeout-minutes"]?.value ?? "",
      concurrency: keys.concurrency ? Object.fromEntries(Object.entries(children(keys.concurrency.lines)).map(([k, v]) => [k, unquote(v.value)])) : null,
      runs: runs(job.lines),
      lines: job.lines,
    };
  }
  const topPerms = top.permissions && Object.fromEntries(Object.entries(children(top.permissions.lines)).map(([k, v]) => [k, v.value]));
  const concurrency = top.concurrency ? Object.fromEntries(Object.entries(children(top.concurrency.lines)).map(([k, v]) => [k, unquote(v.value)])) : null;
  return { file, text, lines, name: unquote(top.name?.value ?? ""), on: on.lines, triggers, permissions: topPerms, concurrency, jobs };
}

const files = readdirSync(DIR).filter((f) => /\.ya?ml$/.test(f)).sort();
const workflows = files.map(load);
const byFile = Object.fromEntries(workflows.map((w) => [w.file, w]));

// A small evaluator for the job conditions, in three values: true, false and U (unknown, such as event data or a
// matrix value). A condition only counts as gated when it is false whatever the unknown values are, so a gate that
// is only mentioned, or joined with `||` to another trigger, does not pass.
const U = Symbol("unknown");
const truth = (v) => (v === U ? U : !(v === "" || v === false || v === null || v === 0));
const not = (v) => (truth(v) === U ? U : !truth(v));
const and = (a, b) => (truth(a) === false || truth(b) === false ? false : truth(a) === true && truth(b) === true ? true : U);
const or = (a, b) => (truth(a) === true || truth(b) === true ? true : truth(a) === false && truth(b) === false ? false : U);
const same = (a, b) => (a === U || b === U ? U : String(a).toLowerCase() === String(b).toLowerCase());

function tokens(src) {
  const out = [];
  const re = /\s*(?:('(?:[^']|'')*')|(&&|\|\||==|!=|<=|>=|[!()<>,])|([A-Za-z_][\w.*-]*)|(\d+(?:\.\d+)?))/y;
  let i = 0;
  while (i < src.length) {
    if (!src.slice(i).trim()) break;
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) throw new Error(`cannot read the condition at "${src.slice(i)}"`);
    i = re.lastIndex;
    if (m[1]) out.push({ str: m[1].slice(1, -1).replace(/''/g, "'") });
    else if (m[2]) out.push({ op: m[2] });
    else if (m[3]) out.push({ id: m[3] });
    else out.push({ num: Number(m[4]) });
  }
  return out;
}

// Evaluates `cond` (with or without `${{ }}`) where `ctx(path)` gives a context value and `fn(name, args)` a function.
function evaluate(cond, ctx, fn) {
  const t = tokens(cond.trim().replace(/^\$\{\{([\s\S]*)\}\}$/, "$1"));
  let p = 0;
  const peek = (op) => t[p]?.op === op;
  const take = (op) => { if (!peek(op)) throw new Error(`expected ${op} in ${cond}`); p++; };
  const orExpr = () => { let v = andExpr(); while (peek("||")) { p++; v = or(v, andExpr()); } return v; };
  const andExpr = () => { let v = cmp(); while (peek("&&")) { p++; v = and(v, cmp()); } return v; };
  const cmp = () => {
    let v = unary();
    while (peek("==") || peek("!=")) {
      const op = t[p++].op;
      const r = same(v, unary());
      v = op === "==" ? r : not(r);
    }
    return v;
  };
  const unary = () => (peek("!") ? (p++, not(unary())) : primary());
  const primary = () => {
    const tok = t[p++];
    if (!tok) throw new Error(`condition ends early: ${cond}`);
    if (tok.op === "(") { const v = orExpr(); take(")"); return v; }
    if ("str" in tok) return tok.str;
    if ("num" in tok) return tok.num;
    if (tok.id === "true" || tok.id === "false") return tok.id === "true";
    if (tok.id === "null") return null;
    if (tok.id && peek("(")) {
      p++;
      const args = [];
      while (!peek(")")) { args.push(orExpr()); if (peek(",")) p++; }
      take(")");
      return fn(tok.id, args);
    }
    if (tok.id) return ctx(tok.id);
    throw new Error(`unexpected ${tok.op} in ${cond}`);
  };
  const v = orExpr();
  if (p !== t.length) throw new Error(`could not read all of ${cond}`);
  return v;
}

const STATUS = /\b(always|success|failure|cancelled)\(\s*\)/;

// Whether each job can run, for one trigger: `vars` gives the known repository variables (the others are unknown),
// `inputs.*` is empty (Run workflow with its defaults, or no inputs at all), and a job that needs a skipped job sees
// `needs.<job>.result == 'skipped'` and empty outputs. `schedule` is the cron of a schedule tick (unknown when not
// given). Nobody cancels the modeled run, so `cancelled()` is false. Returns job name -> true, false or U.
function canRun(wf, event, vars, visibility = U, schedule = U) {
  const result = {};
  const pending = Object.keys(wf.jobs);
  while (pending.length) {
    const i = pending.findIndex((n) => wf.jobs[n].needs.every((d) => d in result));
    assert.ok(i >= 0, `${wf.file}: a job needs a job that does not exist`);
    const name = pending.splice(i, 1)[0];
    const job = wf.jobs[name];
    const skipped = job.needs.filter((d) => result[d] === false);
    const ctx = (path) => {
      if (path === "github.event_name") return event;
      if (path === "github.event.repository.visibility") return visibility;
      if (path === "github.event.schedule") return event === "schedule" ? schedule : "";
      let m;
      if ((m = /^vars\.(\w+)$/.exec(path))) return m[1] in vars ? vars[m[1]] : U;
      if (path.startsWith("inputs.")) return "";
      if ((m = /^needs\.([\w-]+)\.(result|outputs\..+)$/.exec(path))) {
        if (!job.needs.includes(m[1])) return U;
        if (result[m[1]] !== false) return U;
        return m[2] === "result" ? "skipped" : "";
      }
      return U;
    };
    const fn = (f, args) => {
      if (f === "always") return true;
      if (f === "success") return skipped.length ? false : job.needs.length ? U : true;
      if (f === "cancelled") return false;
      if (f === "failure") return skipped.length === job.needs.length && job.needs.length ? false : U;
      if (f === "contains" && args.every((a) => a !== U)) return String(args[0]).toLowerCase().includes(String(args[1]).toLowerCase());
      return U;
    };
    const cond = job.if ? (STATUS.test(job.if) ? job.if : `success() && (${job.if.replace(/^\$\{\{([\s\S]*)\}\}$/, "$1")})`) : "success()";
    result[name] = truth(evaluate(cond, ctx, fn));
  }
  return result;
}

test("the condition reader: the gate joined with || to another trigger does not count", () => {
  const wf = (cond) => ({ file: "x.yml", jobs: { j: { if: cond, needs: [] } } });
  const closed = { SA_AUTOMACAO: "" };
  assert.equal(canRun(wf("github.event_name == 'workflow_dispatch' || vars.SA_AUTOMACAO == 'ligada'"), "schedule", closed).j, false);
  assert.equal(canRun(wf("github.event_name == 'workflow_dispatch' || vars.SA_AUTOMACAO == 'ligada' || github.event_name == 'schedule'"), "schedule", closed).j, true);
  assert.equal(canRun(wf("vars.SA_AUTOMACAO == 'ligada' && (github.event_name == 'workflow_dispatch' || github.event_name == 'schedule')"), "workflow_dispatch", closed).j, false);
  assert.equal(canRun(wf("vars.SA_AUTOMACAO == 'ligada' || github.event.action == 'edited'"), "issues", closed).j, U);
  assert.equal(canRun(wf("${{ !inputs.npm && vars.SA_AUTOMACAO == 'ligada' }}"), "push", { SA_AUTOMACAO: "ligada" }).j, true);
  const chain = { file: "x.yml", jobs: {
    a: { if: "vars.SA_AUTOMACAO == 'ligada'", needs: [] },
    b: { if: "needs.a.outputs.go == 'true'", needs: ["a"] },
    c: { if: "always() && needs.a.result == 'success'", needs: ["a"] },
    d: { if: "always()", needs: ["a"] },
  } };
  assert.deepEqual(canRun(chain, "push", closed), { a: false, b: false, c: false, d: true });
});

const writes = (wf, job) => Object.values(job.permissions ?? wf.permissions ?? {}).some((v) => v === "write")
  || job.runs.some((r) => /\bgit push\b|\bgh (issue|label|release|pr) (create|edit|close|comment)/.test(r));

test("the reader finds every workflow, its triggers and its jobs", () => {
  assert.ok(workflows.length >= 9, `only ${workflows.length} workflows`);
  for (const wf of workflows) {
    assert.ok(wf.name, `${wf.file} has no name`);
    assert.ok(wf.triggers.length, `${wf.file} has no trigger`);
    assert.ok(Object.keys(wf.jobs).length, `${wf.file} has no job`);
  }
  assert.deepEqual(byFile["comunidade.yml"].triggers, ["issues", "schedule", "workflow_dispatch"]);
  assert.deepEqual(Object.keys(byFile["lancar-versao.yml"].jobs), ["versao", "pacote", "testar", "instalacao", "assinar", "lancar", "npm", "site"]);
});

test("every workflow declares its permissions (gates-and-secrets R26)", () => {
  for (const wf of workflows) assert.ok(wf.permissions && Object.keys(wf.permissions).length, `${wf.file} has no top-level permissions`);
});

test("automatic runs carry the gate and Run workflow stays free (gates-and-secrets R1, R2, R4, R19)", () => {
  const withGate = [];
  let checked = 0;
  for (const wf of workflows) {
    if (Object.values(wf.jobs).some((j) => j.if.includes(GATE))) withGate.push(wf.file);
    // codigo.yml waits for a public repository instead: closed means private there (R19).
    const other = wf.file in OTHER_GATES;
    const closed = other ? {} : { SA_AUTOMACAO: "" };
    const open = other ? {} : { SA_AUTOMACAO: "ligada" };
    const opens = new Set();
    const automatic = wf.triggers.filter((t) => AUTOMATIC.has(t));
    for (const event of automatic) {
      const shut = canRun(wf, event, closed, other ? "private" : U);
      const on = canRun(wf, event, open, other ? "public" : U);
      for (const [name, job] of Object.entries(wf.jobs)) {
        if (on[name] !== false) opens.add(name);
        if ((writes(wf, job) || job.uses.includes("publicar-site")) && !UNGATED[wf.file]?.includes(name)) {
          checked++;
          assert.equal(shut[name], false, `${wf.file} job ${name} can write on ${event} without the gate`);
        }
      }
    }
    // The gate must open something: a condition that stays false with SA_AUTOMACAO on would be a dead job.
    for (const [name, job] of Object.entries(wf.jobs)) {
      if (automatic.length && job.if.includes(GATE)) assert.ok(opens.has(name), `${wf.file} job ${name} never runs on its own, even with the gate`);
    }
    // R2: Run workflow, with SA_AUTOMACAO unset and the inputs empty, runs every job that carries the gate.
    if (wf.triggers.includes("workflow_dispatch")) {
      const manual = canRun(wf, "workflow_dispatch", { SA_AUTOMACAO: "" });
      for (const [name, job] of Object.entries(wf.jobs)) {
        if (job.if.includes("vars.SA_AUTOMACAO")) assert.equal(manual[name], true, `${wf.file} job ${name}: Run workflow must not need the gate`);
      }
    }
  }
  assert.ok(checked >= 10, `only ${checked} writing jobs checked on an automatic trigger`);
  assert.deepEqual(withGate.sort(), GATED);
  // R19: CodeQL and Scorecard wait for a public repository; Scorecard skips pull requests.
  const code = byFile["codigo.yml"];
  for (const job of Object.values(code.jobs)) assert.ok(job.if.includes(OTHER_GATES["codigo.yml"]));
  assert.match(code.jobs.scorecard.if, /github\.event_name != 'pull_request'/);
  // R4: the pull request check of "Catalog security" only reads.
  const sec = byFile["seguranca.yml"];
  assert.equal(sec.jobs.conferir.if, "github.event_name == 'pull_request'");
  assert.equal(sec.permissions.contents, "read");
  assert.equal(sec.jobs.conferir.permissions, null);
  assert.match(sec.jobs.varrer.if, /github\.event_name == 'schedule' && vars\.SA_AUTOMACAO == 'ligada'/);
});

test("npm waits for SA_NPM, and the npm field skips the new version (gates-and-secrets R3, R18, R24)", () => {
  const rel = byFile["lancar-versao.yml"];
  assert.match(rel.jobs.npm.if, /vars\.SA_NPM == 'ligado'/);
  assert.match(rel.jobs.npm.if, /needs\.lancar\.result == 'success'/);
  assert.match(rel.jobs.versao.if, /!inputs\.npm &&/);
  assert.equal(rel.jobs.lancar.environment, "lancar");
  assert.equal(rel.jobs.npm.environment, "npm");
  assert.deepEqual(rel.jobs.npm.permissions, { contents: "read", "id-token": "write" });
});

test("the package is signed in a job of its own, before the release, and only that job and npm can ask for an identity (signing-and-sbom R1)", () => {
  const rel = byFile["lancar-versao.yml"];
  assert.deepEqual(rel.jobs.assinar.permissions, { "id-token": "write", attestations: "write" });
  assert.deepEqual(Object.keys(rel.jobs).filter((j) => rel.jobs[j].permissions?.["id-token"]), ["assinar", "npm"]);
  const sign = rel.text.slice(rel.text.indexOf("\n  assinar:"), rel.text.indexOf("\n  lancar:\n"));
  assert.doesNotMatch(sign, /actions\/checkout|npm (ci|install)|secrets\./, "nothing else runs with permission to sign");
  assert.match(sign, /sha256sum -c SHA256SUMS\.txt/);
  // No attestation, no release: `lancar` waits for `assinar`, and the file goes in the Release with the package's name.
  const release = rel.text.slice(rel.text.indexOf("\n  lancar:\n"), rel.text.indexOf("\n  npm:\n"));
  assert.match(release, /needs: \[versao, pacote, testar, instalacao, assinar\]/);
  assert.match(release, /files: \|\n(.*\n)*?\s+release\/specialist-agent-\$\{\{ needs\.versao\.outputs\.versao \}\}\.tgz\.sigstore\.json\n/);
  // Neither job runs after a failed signing: `lancar` has no condition of its own, and npm asks for its success.
  assert.equal(rel.jobs.lancar.if ?? "", "");
  assert.doesNotMatch(sign + release, /continue-on-error/);
  // npm checks the signature of what it downloaded before publishing, also for a tag typed by hand.
  const npm = rel.text.slice(rel.text.indexOf("\n  npm:\n"), rel.text.indexOf("\n  site:\n"));
  const verify = npm.indexOf('gh attestation verify "$PACOTE" --bundle "$PACOTE.sigstore.json" --repo "$GITHUB_REPOSITORY" --signer-workflow "$GITHUB_REPOSITORY/.github/workflows/lancar-versao.yml"');
  assert.ok(verify > 0 && verify < npm.indexOf("npm publish "));
});

test("the SBOM goes out as a file of the Release, taken from inside the package and in the same checksum list (versioning-and-release R11)", () => {
  const text = byFile["lancar-versao.yml"].text;
  const file = "specialist-agent-$VERSAO.sbom.cdx.json";
  assert.ok(text.includes(`tar -xzOf "release/specialist-agent-$VERSAO.tgz" package/dist/sbom.cdx.json > "release/${file}"`));
  assert.ok(text.includes(`sha256sum "specialist-agent-$VERSAO.tgz" "${file}" > SHA256SUMS.txt`));
  // In the run artifact and in the Release: `sha256sum -c` needs every file of the list, also in the npm job.
  assert.equal(text.split("release/specialist-agent-${{ needs.versao.outputs.versao }}.sbom.cdx.json").length - 1, 2);
  assert.match(text, /gh release download .*--pattern "\*\.sbom\.cdx\.json".*--pattern SHA256SUMS\.txt/);
});

test("the site is published after the showcase and the catalog only on success, with the gate (R17; community-showcase R18)", () => {
  const site = byFile["publicar-site.yml"];
  const wr = children(children(site.on).workflow_run.lines);
  const names = list(wr.workflows.value);
  assert.deepEqual(names.sort(), [byFile["atualizar-catalogo.yml"].name, byFile["comunidade.yml"].name, byFile["tips.yml"].name, byFile["social-links.yml"].name, byFile["claims.yml"].name].sort());
  for (const n of names) assert.ok(workflows.some((w) => w.name === n), `"${n}" is not the name of a workflow`);
  assert.deepEqual(list(wr.types.value), ["completed"]);
  const job = site.jobs.publicar;
  assert.ok(job.if.includes(GATE));
  assert.match(job.if, /github\.event_name != 'workflow_run' \|\| github\.event\.workflow_run\.conclusion == 'success'/);
  // The showcase push itself does not publish: its data file is under data/**, but the push is made with GITHUB_TOKEN,
  // which starts no workflow, so the workflow_run above is the only path (community-showcase R18).
  assert.ok(site.triggers.includes("workflow_run"));
});

test("after an issue the site is published only with something new, and nothing takes the place of a publish that waits (site-publishing-and-maintenance R4a to R4c)", () => {
  const site = byFile["publicar-site.yml"];
  const { changed, publicar } = site.jobs;
  // Whether each job runs, for one event and what the look answered ("" when it was skipped or failed).
  const fn = (f) => (assert.equal(f, "cancelled"), false);
  const ctx = (values) => (path) => (path in values ? values[path] : assert.fail(`unexpected ${path}`));
  const looks = (event, from, conclusion) => evaluate(changed.if, ctx({ "github.event_name": event, "github.event.workflow_run.event": from, "github.event.workflow_run.conclusion": conclusion }), fn);
  const publishes = (event, conclusion, answer, gate = "ligada") => evaluate(publicar.if, ctx({ "github.event_name": event, "vars.SA_AUTOMACAO": gate, "github.event.workflow_run.conclusion": conclusion, "needs.changed.outputs.publish": answer }), fn);
  assert.equal(looks("workflow_run", "issues", "success"), true);
  // The daily runs also refresh the stars and the contributors, and Run workflow is a person asking: they always publish.
  for (const from of ["schedule", "workflow_dispatch"]) assert.equal(looks("workflow_run", from, "success"), false, from);
  // The event of a call from "Release" is the caller's.
  for (const event of ["push", "workflow_dispatch"]) assert.equal(looks(event, "", ""), false, event);
  assert.equal(looks("workflow_run", "issues", "failure"), false);
  assert.equal(publishes("workflow_run", "success", "no"), false, "nothing new");
  assert.equal(publishes("workflow_run", "success", "yes"), true, "something new");
  for (const event of ["push", "workflow_dispatch"]) assert.equal(publishes(event, "", ""), true, event);
  assert.equal(publishes("workflow_run", "success", ""), true, "a look that was skipped or failed");
  assert.equal(publishes("workflow_run", "failure", ""), false);
  assert.equal(publishes("workflow_run", "success", "yes", ""), false, "without the gate");
  // The job that looks only reads, and waits in no queue; the one that publishes keeps every run that waits, a release's included.
  assert.deepEqual(changed.permissions, { contents: "read" });
  assert.equal(changed.concurrency, null);
  assert.deepEqual(changed.runs, ['node scripts/site-changed.mjs >> "$GITHUB_OUTPUT"']);
  assert.deepEqual(publicar.needs, ["changed"]);
  assert.deepEqual(publicar.concurrency, { group: "pages", "cancel-in-progress": "false", queue: "max" });
  assert.deepEqual(site.permissions, { contents: "write", discussions: "read" });
  // After a robot, both read the branch as it is, not the commit of the event; a release keeps its tag, then takes the newest data.
  assert.match(changed.lines.join("\n"), /ref: \$\{\{ github\.event\.repository\.default_branch \}\}\n\s+persist-credentials: false/);
  assert.match(publicar.lines.join("\n"), /ref: \$\{\{ inputs\.tag \|\| \(github\.event_name == 'workflow_run' && github\.event\.repository\.default_branch\) \|\| '' \}\}/);
  assert.match(publicar.lines.join("\n"), /if: inputs\.tag\n\s+env:\n\s+BRANCH: \$\{\{ github\.event\.repository\.default_branch \}\}\n\s+run: node scripts\/site-changed\.mjs newest "\$BRANCH"/);
  // The commit noted is the one that is built, and the message is the one the script reads.
  const at = ['site-changed.mjs newest "$BRANCH"', "git rev-parse HEAD", "run: npm ci", "run: npm run build", 'commit-message: "Publish the site ${{ steps.commit.outputs.sha }}"'].map((x) => site.text.indexOf(x));
  assert.ok(at[0] > 0 && at.every((x, i) => !i || x > at[i - 1]), String(at));
});

test("the showcase: triggers, permissions, limit and concurrency (community-showcase R12, R16)", () => {
  const wf = byFile["comunidade.yml"];
  const on = children(wf.on);
  assert.deepEqual(list(children(on.issues.lines).types.value), ["labeled", "unlabeled", "edited", "closed", "reopened"]);
  assert.match(on.schedule.lines.join("\n"), /cron: "23 8 \* \* \*"/);
  assert.deepEqual(wf.permissions, { contents: "write", issues: "write" });
  assert.equal(wf.jobs.vitrine.timeout, "10");
  assert.deepEqual(wf.jobs.vitrine.concurrency, { group: "comunidade", "cancel-in-progress": "false" });
  assert.match(wf.jobs.vitrine.if, /^\(github\.event_name == 'workflow_dispatch' \|\| vars\.SA_AUTOMACAO == 'ligada'\)/);
  assert.match(wf.jobs.vitrine.if, /github\.event\.action == 'unlabeled' && github\.event\.label\.name == 'pack'/);
  // The profiles go through the same robot (profile-showcase R4).
  assert.match(wf.jobs.vitrine.if, /github\.event\.action == 'unlabeled' && github\.event\.label\.name == 'profile'/);
  assert.match(wf.jobs.vitrine.if, /contains\(github\.event\.issue\.labels\.\*\.name, 'profile'\)/);
});

test("the tips: triggers, gate, permissions, limit, concurrency and the data file it saves (community-tips R9, R10)", () => {
  const wf = byFile["tips.yml"];
  assert.equal(wf.name, "Community tips · Dicas da comunidade");
  const on = children(wf.on);
  assert.deepEqual(wf.triggers, ["issues", "schedule", "workflow_dispatch"]);
  assert.deepEqual(list(children(on.issues.lines).types.value), ["labeled", "unlabeled", "edited", "closed", "reopened"]);
  assert.deepEqual(wf.permissions, { contents: "write", issues: "write" });
  assert.equal(wf.jobs.tips.timeout, "10");
  assert.deepEqual(wf.jobs.tips.concurrency, { group: "tips", "cancel-in-progress": "false" });
  assert.match(wf.jobs.tips.if, /^\(github\.event_name == 'workflow_dispatch' \|\| vars\.SA_AUTOMACAO == 'ligada'\)/);
  assert.match(wf.jobs.tips.if, /contains\(github\.event\.issue\.labels\.\*\.name, 'tip'\)/);
  assert.match(wf.jobs.tips.if, /github\.event\.action == 'unlabeled' && github\.event\.label\.name == 'tip'/);
  assert.match(wf.text, /node scripts\/tips\.mjs/);
  assert.match(wf.text, /git add data\/tips\.json\n\s+git commit -m "chore\(community\): update the tips"/);
});

test("the social links: triggers, gate, permissions, labels and the daily link check (social-links R4, R8)", () => {
  const wf = byFile["social-links.yml"];
  assert.equal(wf.name, "Social links · Links das redes");
  assert.deepEqual(wf.triggers, ["issues", "schedule", "workflow_dispatch"]);
  assert.deepEqual(wf.permissions, { contents: "write", issues: "write" });
  assert.deepEqual(wf.jobs.social.concurrency, { group: "social-links", "cancel-in-progress": "false" });
  assert.match(wf.jobs.social.if, /^\(github\.event_name == 'workflow_dispatch' \|\| vars\.SA_AUTOMACAO == 'ligada'\)/);
  for (const label of ["social", "link-removal"]) {
    assert.ok(wf.jobs.social.if.includes(`contains(github.event.issue.labels.*.name, '${label}')`));
    assert.ok(wf.jobs.social.if.includes(`github.event.label.name == '${label}'`));
  }
  assert.deepEqual(wf.text.match(/node scripts\/github\.mjs [^\n]+/g), ["node scripts/github.mjs labels social link-removal approved in-review", 'node scripts/github.mjs back-to-review "$ISSUE" social']);
  assert.match(wf.text, /node scripts\/social\.mjs \$\{\{ github\.event_name != 'issues' && '--check-links' \|\| '' \}\}/);
  assert.match(wf.text, /git add data\/social\.json\n\s+git commit -m "chore\(community\): update the social links"/);
});

test("the answer to a submission: its own workflow, one job for each issue, comments only, nothing of the issue but its number (github-surfaces R11)", () => {
  const wf = byFile["submission-received.yml"];
  assert.deepEqual(wf.triggers, ["issues", "workflow_dispatch"]);
  assert.deepEqual(list(children(children(wf.on).issues.lines).types.value), ["labeled"]);
  assert.deepEqual(wf.permissions, { contents: "read", issues: "write" });
  const job = wf.jobs.answer;
  assert.deepEqual(job.concurrency, { group: "submission-received-${{ github.event.issue.number || inputs.issue }}", "cancel-in-progress": "false" });
  assert.match(job.if, /^github\.event_name == 'workflow_dispatch' \|\| \(vars\.SA_AUTOMACAO == 'ligada' && /);
  assert.deepEqual([...job.if.matchAll(/label\.name == '([^']+)'/g)].map((m) => m[1]), ["pack", "profile", "tip", "social"]);
  assert.deepEqual(job.runs, ['node scripts/received.mjs "$ISSUE"']);
  assert.doesNotMatch(wf.text, /github\.event\.issue\.(title|body|user)/);
  // Its failure holds nobody: the site is published after the showcase, the tips and the links, never after this one.
  assert.ok(!byFile["publicar-site.yml"].text.includes(`"${wf.name}"`));
});

test("a workflow that pushes has a concurrency group that does not cancel (gates-and-secrets R26)", () => {
  let pushing = 0;
  for (const wf of workflows) {
    const jobs = Object.entries(wf.jobs).filter(([, j]) => /\bgit push\b|uses:\s*JamesIves\/github-pages-deploy-action@/.test(j.lines.join("\n")));
    if (!jobs.length) continue;
    pushing++;
    for (const [name, job] of jobs) {
      const concurrency = wf.concurrency ?? job.concurrency;
      assert.ok(concurrency?.group, `${wf.file} > ${name} pushes without a concurrency group`);
      assert.equal(concurrency["cancel-in-progress"], "false", `${wf.file} > ${name} must not cancel a run that may be pushing`);
    }
  }
  assert.ok(pushing >= 5, `only ${pushing} pushing workflows found`);
});

test("a run that an issue or another workflow starts only to skip takes no place in a queue (gates-and-secrets R26)", () => {
  // GitHub keeps one waiting run for each group (unless it says queue: max), and a workflow's group is taken before the job's condition is read: with it
  // there, any issue opened by anyone dropped the publish, the approval or the claim that was waiting.
  const started = workflows.filter((w) => ["issues", "workflow_run"].some((t) => w.triggers.includes(t)));
  assert.ok(started.length >= 7, `only ${started.length} workflows found`);
  for (const wf of started) {
    assert.equal(wf.concurrency, null, `${wf.file}: the concurrency group goes on the job`);
    // A job that only reads has nothing to put in a queue.
    for (const [name, job] of Object.entries(wf.jobs)) if (job.if && writes(wf, job)) assert.ok(job.concurrency?.group, `${wf.file} > ${name} has no concurrency group`);
  }
});

test("every bot push rebases first and tries once more (gates-and-secrets R25; community-showcase R15)", () => {
  let found = 0;
  for (const wf of workflows) {
    for (const [name, job] of Object.entries(wf.jobs)) {
      for (const script of job.runs) {
        const lines = script.split("\n").map((l) => l.trim());
        const push = lines.findIndex((l) => /\bgit push\b/.test(l) && !l.startsWith("#"));
        if (push < 0) continue;
        found++;
        const where = `${wf.file} job ${name}`;
        const pull = lines.findIndex((l) => /\bgit pull --rebase origin "\$\{?GITHUB_REF_NAME\}?"/.test(l));
        assert.ok(pull >= 0 && pull <= push, `${where} pushes without rebasing on the branch first`);
        if (NO_RETRY.has(wf.file)) continue;
        // Between the push that went through and its exit, nothing; in the newsletter only, the outputs of the step for
        // the notice, when the push carried the run's own commit (weekly-newsletter R13).
        const outputs = wf.file === "newsletter.yml"
          ? String.raw`(?:\s*#[^\n]*\n)*\s*if \[ -n "\$\(git rev-list FETCH_HEAD\.\.HEAD\)" \]; then\n(?:\s*echo "[^\n]*" >> "\$GITHUB_OUTPUT"\n)+\s*fi\n`
          : "";
        assert.match(script, new RegExp(String.raw`for (\w+) in 1 2; do\n\s*if git pull --rebase origin "\$GITHUB_REF_NAME"( && |; then\n)[\s\S]*?git push origin "HEAD:\$GITHUB_REF_NAME"; then\n${outputs}\s*exit 0\n\s*fi\n[\s\S]*?git rebase --abort 2>\/dev\/null \|\| true\n[\s\S]*?done\n\s*exit 1`), `${where} must retry the push once`);
        // The catalog bot ran npm test before the rebase: when the rebase brings in commits it builds and validates again.
        if (wf.file === "atualizar-catalogo.yml") {
          const pulled = script.indexOf('git pull --rebase');
          const check = script.indexOf("node scripts/build.mjs && node scripts/validate.mjs || exit 1");
          assert.ok(check > pulled && check < script.indexOf('git push origin'), `${where} must build and validate again after a rebase that brings commits`);
          assert.match(script, /if \[ "\$\(git rev-parse HEAD~1\)" != "\$BASE" \]; then/);
          assert.doesNotMatch(script, /--amend/, `${where} must not amend a commit that may no longer be its own`);
        }
      }
    }
  }
  assert.equal(found, 10, "the nine data robots and the release push");
});

test("no secret, token or event data in a run line (gates-and-secrets R27; community-showcase R14)", () => {
  for (const wf of workflows) {
    for (const [name, job] of Object.entries(wf.jobs)) {
      for (const script of job.runs) {
        for (const expr of script.match(/\$\{\{[\s\S]*?\}\}/g) ?? []) {
          assert.doesNotMatch(expr, /secrets\.|github\.token|github\.event\.|github\.head_ref/, `${wf.file} job ${name} puts ${expr} in a run line`);
        }
      }
    }
    assert.doesNotMatch(wf.text, /\bgh[pousr]_[A-Za-z0-9]{20,}|\bnpm_[A-Za-z0-9]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}/, `${wf.file} has what looks like a token`);
  }
});

test("every action outside the repository is pinned by commit, with the version in a comment (gates-and-secrets R27; supply-chain R10a)", () => {
  let count = 0;
  for (const wf of workflows) {
    for (const line of wf.lines) {
      const m = /^\s*(?:- )?uses:\s*(\S+)(.*)$/.exec(line);
      if (!m) continue;
      count++;
      if (m[1].startsWith("./")) continue;
      assert.match(m[1], /^[\w.-]+\/[\w.-]+(\/[\w./-]+)?@[0-9a-f]{40}$/, `${wf.file}: ${m[1]} is not pinned by a full commit`);
      assert.match(m[2], /#\s*v\d/, `${wf.file}: ${m[1]} has no version comment`);
    }
  }
  assert.ok(count > 20, `only ${count} uses lines found`);
});

test("the author claim: triggers, gate, write only on approval, permissions, limit and concurrency (author-claim R10 to R12)", () => {
  const wf = byFile["claims.yml"];
  const on = children(wf.on);
  assert.deepEqual(wf.triggers, ["issues", "workflow_dispatch"]);
  assert.deepEqual(list(children(on.issues.lines).types.value), ["opened", "edited", "reopened", "labeled"]);
  assert.deepEqual(wf.permissions, { contents: "write", issues: "write" });
  const job = wf.jobs.check;
  // One group for each claim and one apart for its approval, so no claim takes the waiting place of another.
  assert.deepEqual(job.concurrency, { group: "claims-${{ github.event.issue.number || inputs.issue }}-${{ github.event_name == 'workflow_dispatch' || github.event.label.name == 'approved' || github.event.label.name == 'aprovado' }}", "cancel-in-progress": "false" });
  assert.equal(job.timeout, "10");
  assert.match(job.if, /^github\.event_name == 'workflow_dispatch' \|\| \(vars\.SA_AUTOMACAO == 'ligada' && contains\(github\.event\.issue\.labels\.\*\.name, 'claim'\)/);
  // The record flag only goes with the approval label being added (new or old name), or Run workflow; the data reach the script through env.
  assert.match(wf.text, /APROVADO: \$\{\{ github\.event_name == 'workflow_dispatch' \|\| \(github\.event\.action == 'labeled' && \(github\.event\.label\.name == 'approved' \|\| github\.event\.label\.name == 'aprovado'\)\) \}\}/);
  assert.match(job.if, /github\.event\.label\.name == 'approved' \|\| github\.event\.label\.name == 'aprovado'/);
  assert.match(wf.text, /if \[ "\$APROVADO" = "true" \]; then\n\s*node scripts\/claims\.mjs --issue "\$ISSUE" --comment "\$RUNNER_TEMP\/claim\.md" --record\n\s*else\n\s*node scripts\/claims\.mjs --issue "\$ISSUE" --comment "\$RUNNER_TEMP\/claim\.md"\n/);
  assert.equal(job.runs.filter((r) => /--record/.test(r)).length, 1);
  assert.ok(job.runs.some((r) => /^node scripts\/github\.mjs labels claim approved$/.test(r)));
  // It commits only data/catalog.json, after the build validation.
  const save = job.runs.find((r) => /git push/.test(r));
  assert.ok(save.indexOf("node scripts/validate.mjs") < save.indexOf("git commit"));
  assert.match(save, /git add data\/catalog\.json\n/);
  // It saves before it comments, and updates the robot's one comment found by the hidden mark.
  const comment = job.runs.findIndex((r) => /gh issue comment/.test(r));
  assert.ok(job.runs.indexOf(save) < comment, "the record runs before the comment");
  assert.match(job.runs[comment], /<!-- specialist-agent-claim -->/);
  assert.match(job.runs[comment], /gh api -X PATCH "repos\/\$GITHUB_REPOSITORY\/issues\/comments\/\$id"/);
  assert.match(job.runs[comment], /Nothing was saved in the catalog/);
});

test("the catalog robots record the changes and commit data/changes.json (catalog-changes-feed R8)", () => {
  for (const [file, job] of [["atualizar-catalogo.yml", "atualizar"], ["seguranca.yml", "varrer"]]) {
    const runs = byFile[file].jobs[job].runs;
    const at = (re) => runs.findIndex((r) => re.test(r));
    const changes = at(/^node scripts\/changes\.mjs$/);
    assert.ok(changes > at(/^node scripts\/security\.mjs$/), `${file}: changes after the security read`);
    assert.ok(changes < at(/^node scripts\/build\.mjs$/), `${file}: changes before the catalog build`);
    assert.ok(runs.some((r) => /git add [^\n]*data\/changes\.json/.test(r)), `${file}: data/changes.json in the commit`);
  }
});

test("the catalog robots commit the generated marketplace with the catalog (data-pipeline R2)", () => {
  for (const [file, job] of [["atualizar-catalogo.yml", "atualizar"], ["seguranca.yml", "varrer"]]) {
    const adds = byFile[file].jobs[job].runs.join("\n").match(/git add [^\n]*/g) ?? [];
    const withCatalog = adds.filter((line) => /(^| )catalog( |$)/.test(line));
    assert.ok(withCatalog.length > 0, `${file}: a git add with catalog`);
    for (const line of withCatalog) assert.match(line, / \.claude-plugin\/marketplace\.json( |$)/, `${file}: ${line}`);
  }
});
// The `- ` items of a job's `steps:` list, each as its block of lines.
function steps(job) {
  const at = job.lines.findIndex((l) => /^\s*steps:\s*$/.test(l));
  if (at < 0) return []; // A job that calls another workflow (`uses:`) has no steps.
  const block = section(job.lines, at, indentOf(job.lines[at]));
  const indent = Math.min(...block.filter((l) => /^\s*- /.test(l)).map(indentOf));
  const out = [];
  for (const l of block) {
    if (/^\s*- /.test(l) && indentOf(l) === indent) out.push([l]);
    else if (out.length) out.at(-1).push(l);
  }
  return out.map((lines) => lines.join("\n"));
}

test("video suggestions: the gated suggest job, the ungated cleanup and the YouTube key in one step (gates-and-secrets R1, R3a, R4a, R8a; video-suggestions R2, R17, R18)", () => {
  const wf = byFile["video-suggestions.yml"];
  assert.equal(wf.name, "Suggest videos · Sugerir vídeos");
  assert.deepEqual(wf.triggers, ["schedule", "workflow_dispatch"]);
  // The weekly tick searches; the daily tick only cleans, so a comment is gone by day 29 (video-suggestions R17).
  assert.deepEqual([...children(wf.on).schedule.lines.join("\n").matchAll(/cron: "([^"]+)"/g)].map((m) => m[1]), ["29 11 * * 2", "17 3 * * *"]);
  assert.deepEqual(Object.keys(children(children(children(wf.on).workflow_dispatch.lines).inputs.lines)), ["items", "since_days"]);
  assert.deepEqual(wf.permissions, { contents: "read", issues: "write" });
  assert.deepEqual(wf.concurrency, { group: "video-suggestions", "cancel-in-progress": "false" });
  const { cleanup, suggest } = wf.jobs;
  assert.deepEqual(Object.keys(wf.jobs), ["cleanup", "suggest"]);
  for (const job of [cleanup, suggest]) {
    assert.equal(job.timeout, "10");
    assert.match(job.lines.join("\n"), /node-version: 24/);
  }
  // R4a: the cleanup runs on every tick and on Run workflow, does only the cleanup, and sees no secret but GITHUB_TOKEN.
  assert.equal(cleanup.if, "");
  assert.equal(cleanup.permissions, null);
  assert.deepEqual(cleanup.runs, ["node scripts/video-suggestions.mjs cleanup"]);
  assert.deepEqual([...cleanup.lines.join("\n").matchAll(/secrets\.(\w+)/g)].map((m) => m[1]), ["GITHUB_TOKEN"]);
  // The suggest job comes after the cleanup; on the schedule it needs both variables.
  assert.deepEqual(suggest.needs, ["cleanup"]);
  assert.equal(canRun(wf, "schedule", { SA_AUTOMACAO: "", SA_VIDEOS: "ligado" }).suggest, false);
  assert.equal(canRun(wf, "schedule", { SA_AUTOMACAO: "ligada", SA_VIDEOS: "" }).suggest, false);
  const on = { SA_AUTOMACAO: "ligada", SA_VIDEOS: "ligado" };
  assert.equal(canRun(wf, "schedule", on, U, "29 11 * * 2").suggest, true);
  assert.equal(canRun(wf, "schedule", on, U, "17 3 * * *").suggest, false, "the daily tick only cleans");
  assert.equal(canRun(wf, "workflow_dispatch", { SA_AUTOMACAO: "", SA_VIDEOS: "" }).suggest, true);
  for (const tick of ["29 11 * * 2", "17 3 * * *"]) assert.equal(canRun(wf, "schedule", { SA_AUTOMACAO: "" }, U, tick).cleanup, true);
  // A failed cleanup does not hold the suggestions; a cancel stops them.
  assert.match(suggest.if, /^\$\{\{ !cancelled\(\) && \(/);
  // No job keeps the GitHub token in .git/config, where the step with the YouTube key could read it (R8a).
  for (const job of [cleanup, suggest]) {
    const checkout = steps(job).filter((s) => s.includes("actions/checkout@"));
    assert.equal(checkout.length, 1);
    assert.match(checkout[0], /persist-credentials: false/);
  }
  // R8a: the YouTube key reaches only the search step, which has no GitHub token.
  const all = steps(suggest);
  const withKey = all.filter((s) => s.includes("secrets.SA_YOUTUBE_API_KEY"));
  assert.equal(withKey.length, 1);
  assert.match(withKey[0], /name: Search YouTube for videos · Buscar vídeos no YouTube/);
  assert.match(withKey[0], /SA_YOUTUBE_API_KEY: \$\{\{ secrets\.SA_YOUTUBE_API_KEY \}\}/);
  assert.doesNotMatch(withKey[0], /GITHUB_TOKEN|GH_TOKEN|github\.token/);
  assert.deepEqual(wf.lines.filter((l) => l.includes("SA_YOUTUBE_API_KEY")).map((l) => l.trim()), ["SA_YOUTUBE_API_KEY: ${{ secrets.SA_YOUTUBE_API_KEY }}"], "the key is named only in the search step");
  // Nothing is committed or uploaded (video-suggestions R16).
  assert.doesNotMatch(wf.text, /git push|git commit|upload-artifact/);
});

test("names on GitHub: every workflow, job and step name is English first, the Portuguese after (github-surfaces R1, R8)", () => {
  const english = /^[\x20-\x7E]+ · \S.*$/;
  let stepsSeen = 0;
  for (const wf of workflows) {
    assert.match(wf.name, english, `${wf.file}: workflow name "${wf.name}"`);
    // Without a name, the Actions tab and the pull request checks show the job id, which stays Portuguese.
    for (const [id, job] of Object.entries(wf.jobs)) {
      if (id === "instalar") continue; // the matrix job, named per case below
      assert.match(job.name, english, `${wf.file}: job ${id} named "${job.name}"`);
    }
    for (const line of wf.lines) {
      const m = /^\s*- name: (.+)$/.exec(line);
      if (!m) continue;
      stepsSeen++;
      assert.match(unquote(m[1]), english, `${wf.file}: step name "${m[1]}"`);
    }
    // Labels are ensured only through scripts/github.mjs, which renames the old Portuguese label first (R2).
    assert.doesNotMatch(wf.text, /gh label (create|edit)/, `${wf.file}: labels go through scripts/github.mjs`);
    assert.doesNotMatch(wf.text, /--(add-|remove-)?label[ =]?["']?(aprovado|curadoria|em-analise)\b/, `${wf.file}: an old label name used to write`);
  }
  assert.ok(stepsSeen >= 40, `only ${stepsSeen} named steps`);
  // The matrix job: the system and the Node case, English first; the matrix values stay (check-agent.mjs reads them).
  const install = byFile["testar-instalacao.yml"].jobs.instalar;
  assert.equal(install.name, "${{ matrix.os }} (${{ matrix.node == 'sistema' && 'system Node · Node do sistema' || 'own Node · Node próprio' }})");
  assert.match(install.runs.join("\n"), /check-agent\.mjs --node=\$\{\{ matrix\.node \}\}/);
});

test("the label sync: gated on push, free on Run workflow, every label through the script (github-surfaces R2)", () => {
  const wf = byFile["labels.yml"];
  assert.deepEqual(wf.triggers, ["push", "workflow_dispatch"]);
  assert.deepEqual(wf.permissions, { contents: "read", issues: "write" });
  assert.deepEqual(wf.jobs.sync.runs, ["node scripts/github.mjs labels --all"]);
  assert.equal(canRun(wf, "push", { SA_AUTOMACAO: "" }).sync, false);
  assert.equal(canRun(wf, "workflow_dispatch", { SA_AUTOMACAO: "" }).sync, true);
  // Every robot that writes a label goes through the script, with the labels it uses.
  const uses = (file) => workflows.find((w) => w.file === file).text.match(/node scripts\/github\.mjs [^\n]+/g) ?? [];
  assert.deepEqual(uses("comunidade.yml"), ["node scripts/github.mjs labels pack profile approved in-review", 'node scripts/github.mjs back-to-review "$ISSUE" "$KIND"']);
  assert.deepEqual(uses("tips.yml"), ["node scripts/github.mjs labels tip approved in-review", 'node scripts/github.mjs back-to-review "$ISSUE" tip']);
  assert.match(byFile["tips.yml"].text, /contains\(github\.event\.issue\.labels\.\*\.name, 'approved'\) \|\| contains\(github\.event\.issue\.labels\.\*\.name, 'aprovado'\)/);
  assert.deepEqual(uses("descobrir-projetos.yml"), ["node scripts/github.mjs weekly-list candidates candidatos.md"]);
  assert.deepEqual(uses("atualizar-catalogo.yml"), ['node scripts/github.mjs weekly-list review "$RUNNER_TEMP/revisar.md"']);
  assert.deepEqual(uses("video-suggestions.yml"), ['node scripts/github.mjs standing-issue videos corpo.md)"']);
  // The edit check reads the approval label under both names.
  assert.match(byFile["comunidade.yml"].text, /contains\(github\.event\.issue\.labels\.\*\.name, 'approved'\) \|\| contains\(github\.event\.issue\.labels\.\*\.name, 'aprovado'\)/);
});

test("the site build reads the Discussions categories with the workflow token (community-hub R14)", () => {
  const site = byFile["publicar-site.yml"];
  assert.equal(site.permissions.discussions, "read");
  assert.match(site.text, /- name: Build the data and the site[^\n]*\n\s+env:\n\s+GITHUB_TOKEN: \$\{\{ secrets\.GITHUB_TOKEN \}\}/);
  // A publish without the public data stops (data-pipeline R23a), and no other workflow sets that.
  assert.match(site.text, /\n\s+SA_PUBLISH: "1"\n/);
  assert.deepEqual(workflows.filter((w) => w.text.includes("SA_PUBLISH: ")).map((w) => w.file), ["publicar-site.yml"]);
  // The release calls it: the caller grants the same permission.
  assert.deepEqual(byFile["lancar-versao.yml"].jobs.site.permissions, { contents: "write", discussions: "read" });
});

test("the skill .zip step runs after the build and before publishing, with no secret (site/install-with-ai.md R15)", () => {
  const site = byFile["publicar-site.yml"];
  const runsOf = site.jobs.publicar.runs;
  const build = runsOf.indexOf("npm run build");
  const zip = runsOf.indexOf("node scripts/zip-skills.mjs");
  assert.ok(build >= 0 && zip > build, "the .zip step comes after the build");
  const step = /- name: Build the skill \.zip files · Gerar os \.zip de skill\n((?:\s{8}.*\n)+)/.exec(site.text);
  assert.ok(step, "the step has its bilingual name");
  assert.doesNotMatch(step[1], /secrets\.|env:|continue-on-error/);
  assert.ok(site.text.indexOf("node scripts/zip-skills.mjs") < site.text.indexOf("uses: JamesIves/github-pages-deploy-action"), "before publishing");
});

test("the pull request policy: only on a pull request, read only, the number through env (method-gates R18)", () => {
  const wf = byFile["validar.yml"];
  assert.deepEqual(wf.triggers, ["push", "pull_request"]);
  assert.deepEqual(wf.permissions, { contents: "read" });
  const job = wf.jobs.policy;
  assert.deepEqual(job.permissions, { contents: "read", "pull-requests": "read" });
  assert.equal(job.timeout, "5");
  assert.equal(canRun(wf, "push", {}).policy, false);
  assert.equal(canRun(wf, "pull_request", {}).policy, true);
  assert.equal(canRun(wf, "push", {}).validar, true, "the tests run on a push too");
  assert.deepEqual(job.runs, ['node scripts/pr-policy.mjs "$PR_NUMBER"']);
  const text = job.lines.join("\n");
  assert.match(text, /PR_NUMBER: \$\{\{ github\.event\.pull_request\.number \}\}/);
  // Its only credential is the job's own token, which the checkout does not leave behind.
  assert.deepEqual(text.match(/secrets\.\w+/g), ["secrets.GITHUB_TOKEN"]);
  assert.match(text, /persist-credentials: false/);
  // It installs nothing: the script and the client it imports use only Node.
  assert.ok(!/npm (ci|install)/.test(text));
  for (const file of ["pr-policy.mjs", "github.mjs", "is-main.mjs"]) {
    const imports = [...readFileSync(new URL(`../scripts/${file}`, import.meta.url), "utf8").matchAll(/^import .* from "([^"]+)";/gm)].map((m) => m[1]);
    assert.ok(imports.length && imports.every((i) => i.startsWith("node:") || i === "./github.mjs" || i === "./is-main.mjs"), `${file}: ${imports}`);
  }
  // `ship` asks for a check by the start of its name: each one is a job of this workflow.
  for (const need of NEEDED) assert.ok(Object.values(wf.jobs).some((j) => j.name.startsWith(need)), `no job named "${need}"`);
});

test("the robot watch: every robot in its list, no gate, issues only, the run through env, nothing installed (method-gates R23)", () => {
  const wf = byFile["robot-watch.yml"];
  assert.deepEqual(wf.triggers, ["workflow_run", "workflow_dispatch"]);
  // Every workflow with a schedule, plus the release, the site and the ones that answer an issue. A new robot must join the list, by its exact name.
  const robots = workflows.filter((w) => w.triggers.includes("schedule") || ["lancar-versao.yml", "publicar-site.yml", "claims.yml", "propor-projeto.yml", "submission-received.yml"].includes(w.file)).map((w) => w.name);
  const on = children(children(wf.on).workflow_run.lines);
  const watched = on.workflows.lines.filter((l) => l.trim().startsWith("- ")).map((l) => unquote(l.trim().slice(2)));
  assert.deepEqual([...watched].sort(), [...robots].sort());
  assert.ok(watched.length >= 8 && !watched.includes(wf.name), "the watch does not watch itself");
  assert.deepEqual(list(on.types.value), ["completed"]);
  // No gate: a failure is seen with SA_AUTOMACAO off. A check of a pull request is not a robot.
  const job = wf.jobs.watch;
  assert.ok(!wf.text.includes("SA_AUTOMACAO =="), "the watch has no gate");
  assert.equal(canRun(wf, "workflow_dispatch", { SA_AUTOMACAO: "" }).watch, true);
  assert.match(job.if, /github\.event\.workflow_run\.event != 'pull_request'/);
  // It reads the repository and the jobs of a run, and writes issues, nothing else.
  assert.deepEqual(wf.permissions, { contents: "read" });
  assert.deepEqual(job.permissions, { actions: "read", contents: "read", issues: "write" });
  assert.equal(job.timeout, "5");
  // One at a time for each workflow watched, on the job: a skipped run of a pull request takes nobody's place.
  assert.equal(wf.concurrency, null);
  const group = children(children(job.lines).concurrency.lines);
  assert.equal(group.group.value, "robot-watch-${{ github.event.workflow_run.workflow_id || 'trial' }}");
  assert.equal(group["cancel-in-progress"].value, "false");
  // "Run workflow" tries it: a name and one of two conclusions, used when there is no finished run.
  const inputs = children(children(children(wf.on).workflow_dispatch.lines).inputs.lines);
  assert.deepEqual(Object.keys(inputs), ["workflow", "conclusion"]);
  assert.deepEqual(list(children(inputs.conclusion.lines).options.value), ["failure", "success"]);
  // The script of the default branch, never the commit of the run it watches; the finished run through env.
  assert.deepEqual(job.runs, ["node scripts/robot-watch.mjs"]);
  const text = job.lines.join("\n");
  assert.ok(!/\bref:/.test(text), "the checkout names no ref");
  assert.match(text, /persist-credentials: false/);
  assert.deepEqual(text.match(/secrets\.\w+/g), ["secrets.GITHUB_TOKEN"]);
  for (const [name, from, other] of [["WATCH_WORKFLOW", "name", "inputs.workflow"], ["WATCH_CONCLUSION", "conclusion", "inputs.conclusion"], ["WATCH_EVENT", "event", "'workflow_dispatch'"], ["WATCH_URL", "html_url", "format('{0}/{1}/actions/runs/{2}', github.server_url, github.repository, github.run_id)"]]) {
    assert.ok(text.includes(`${name}: \${{ github.event.workflow_run.${from} || ${other} }}`), `${name} comes from the finished run, or from "Run workflow"`);
  }
  // It installs nothing: the script and what it imports use only Node.
  assert.ok(!/npm (ci|install)/.test(text));
  for (const file of ["robot-watch.mjs", "github.mjs", "is-main.mjs"]) {
    const imports = [...readFileSync(new URL(`../scripts/${file}`, import.meta.url), "utf8").matchAll(/^import .* from "([^"]+)";/gm)].map((m) => m[1]);
    assert.ok(imports.length && imports.every((i) => i.startsWith("node:") || i === "./github.mjs" || i === "./is-main.mjs"), `${file}: ${imports}`);
  }
});

test("the health robot: Monday, gated, reads and writes issues only, nothing installed, one at a time (health-report R10)", () => {
  const wf = byFile["health.yml"];
  assert.equal(wf.name, "Repository health · Saúde do repositório");
  assert.deepEqual(wf.triggers, ["schedule", "workflow_dispatch"]);
  assert.match(children(wf.on).schedule.lines.join("\n"), /cron: "\d+ \d+ \* \* 1"/);
  assert.deepEqual(wf.permissions, { contents: "read" });
  assert.deepEqual(wf.concurrency, { group: "health", "cancel-in-progress": "false" });
  assert.deepEqual(Object.keys(wf.jobs), ["report"]);
  const job = wf.jobs.report;
  assert.equal(job.if, "github.event_name == 'workflow_dispatch' || vars.SA_AUTOMACAO == 'ligada'");
  assert.deepEqual(job.permissions, { contents: "read", issues: "write", "pull-requests": "read" });
  assert.equal(job.timeout, "5");
  assert.deepEqual(job.runs, ["node scripts/health.mjs"]);
  // It installs nothing: the script and what it imports use only Node. Its only credential is the job's token, not kept by the checkout.
  const text = job.lines.join("\n");
  assert.ok(!/npm (ci|install|test)/.test(text));
  assert.ok(!/\bref:/.test(text), "the checkout names no ref");
  assert.match(text, /persist-credentials: false/);
  assert.match(text, /package-manager-cache: false/);
  assert.deepEqual(text.match(/uses: [^@\s]+/g), ["uses: actions/checkout", "uses: actions/setup-node"]);
  assert.deepEqual(text.match(/secrets\.\w+/g), ["secrets.GITHUB_TOKEN"]);
  for (const file of ["health.mjs", "robot-watch.mjs", "github.mjs", "is-main.mjs"]) {
    const imports = [...readFileSync(new URL(`../scripts/${file}`, import.meta.url), "utf8").matchAll(/^import .* from "([^"]+)";/gm)].map((m) => m[1]);
    assert.ok(imports.length && imports.every((i) => i.startsWith("node:") || ["./github.mjs", "./is-main.mjs", "./robot-watch.mjs"].includes(i)), `${file}: ${imports}`);
  }
  // The robot watch sees it fail (method-gates R23).
  assert.ok(byFile["robot-watch.yml"].text.includes(`- "${wf.name}"`));
});

test("the numbers dashboard: weekly, gated, contents only, its own file, nothing installed (numbers-dashboard R8)", () => {
  const wf = byFile["numbers.yml"];
  assert.equal(wf.name, "Numbers dashboard · Painel de números");
  assert.deepEqual(wf.triggers, ["schedule", "workflow_dispatch"]);
  assert.match(children(wf.on).schedule.lines.join("\n"), /cron: "\d+ \d+ \* \* 1"/);
  assert.deepEqual(wf.permissions, { contents: "write" });
  // One at a time with "Update catalog", which pushes to the same branch on the same morning.
  assert.deepEqual(wf.concurrency, { group: "catalogo", "cancel-in-progress": "false" });
  assert.deepEqual(wf.concurrency, byFile["atualizar-catalogo.yml"].concurrency);
  const job = wf.jobs.numbers;
  assert.equal(job.if, "github.event_name == 'workflow_dispatch' || vars.SA_AUTOMACAO == 'ligada'");
  assert.equal(job.permissions, null);
  assert.equal(job.timeout, "10");
  // The script, then the commit of its file and of nothing else. A file that is new counts as a change.
  assert.equal(job.runs.length, 2);
  assert.equal(job.runs[0], "node scripts/numbers.mjs");
  assert.deepEqual(job.runs[1].match(/^\s*git add .*$/gm).map((l) => l.trim()), ["git add data/numbers.json"]);
  assert.match(job.runs[1], /if git diff --cached --quiet; then/);
  assert.deepEqual(job.runs[1].match(/^\s*git commit .*$/gm).map((l) => l.trim()), [`git commit -m "chore(numbers): add the week's numbers"`]);
  // It installs nothing: the script and what it imports use only Node. Its only credential is the job's token.
  const text = job.lines.join("\n");
  assert.ok(!/npm (ci|install|test)/.test(text));
  assert.deepEqual(text.match(/uses: [^@\s]+/g), ["uses: actions/checkout", "uses: actions/setup-node"]);
  assert.deepEqual(text.match(/secrets\.\w+/g), ["secrets.GITHUB_TOKEN"]);
  for (const file of ["numbers.mjs", "github.mjs", "is-main.mjs"]) {
    const imports = [...readFileSync(new URL(`../scripts/${file}`, import.meta.url), "utf8").matchAll(/^import .* from "([^"]+)";/gm)].map((m) => m[1]);
    assert.ok(imports.length && imports.every((i) => i.startsWith("node:") || i === "./github.mjs" || i === "./is-main.mjs"), `${file}: ${imports}`);
  }
});

test("the weekly newsletter: one Friday tick, gated, two jobs, each with only what it needs (weekly-newsletter R8, R13)", () => {
  const wf = byFile["newsletter.yml"];
  const code = (lines) => lines.map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  const pinned = (line, name) => assert.match(line, new RegExp(`^- uses: actions/${name}@[0-9a-f]{40} # v[\\d.]+$`));
  assert.equal(wf.name, "Weekly newsletter · Newsletter semanal");
  // Nothing at the top but these keys, and two jobs: a top-level `env:` or a third job would escape what is pinned below.
  assert.deepEqual(Object.keys(children(wf.lines)), ["name", "on", "permissions", "concurrency", "jobs"]);
  assert.deepEqual(Object.keys(wf.jobs), ["draft", "tell"]);
  assert.deepEqual(wf.triggers, ["schedule", "workflow_dispatch"]);
  // One tick, on Friday: a second cron line, or the Friday one commented out, fails here.
  const crons = code(children(wf.on).schedule.lines);
  assert.equal(crons.length, 1);
  assert.match(crons[0], /^- cron: "\d+ \d+ \* \* 5"$/);
  // The top-level permission is the one of the job that writes; the other job sets its own.
  assert.deepEqual(wf.permissions, { contents: "write" });
  // A group of its own: no other workflow uses it, so a long run of another robot never takes the place of this one.
  assert.deepEqual(wf.concurrency, { group: "newsletter", "cancel-in-progress": "false" });
  assert.deepEqual(workflows.filter((w) => w.concurrency?.group === "newsletter").map((w) => w.file), ["newsletter.yml"]);

  // The job that writes the draft (R8).
  const job = wf.jobs.draft;
  assert.deepEqual(Object.keys(children(job.lines)), ["name", "if", "runs-on", "timeout-minutes", "outputs", "steps"]);
  assert.equal(job.permissions, null);
  assert.equal(job.if, "github.event_name == 'workflow_dispatch' || vars.SA_AUTOMACAO == 'ligada'");
  assert.equal(job.timeout, "10");
  // What it hands to the notice: the file saved and the commit that saved it, from the save step only.
  assert.deepEqual(code(children(job.lines).outputs.lines), ["file: ${{ steps.save.outputs.file }}", "commit: ${{ steps.save.outputs.commit }}"]);
  // Five steps with these lines and no other: no step is skipped, allowed to fail or handed a variable.
  const all = steps(job).map((s) => code(s.split("\n")));
  assert.equal(all.length, 5);
  // The checkout keeps its token for the push and brings the whole history: the script compares today with an older
  // commit (the one the draft before names, or one made at least 7 days ago), and the default checkout brings only the
  // last one.
  pinned(all[0][0], "checkout");
  assert.deepEqual(all[0].slice(1), ["with:", "fetch-depth: 0"]);
  // Node, with the npm cache off: nothing a pull request stored is restored in a job that can push.
  pinned(all[1][0], "setup-node");
  assert.deepEqual(all[1].slice(1), ["with:", "node-version: 24", "package-manager-cache: false"]);
  // The dependencies the catalog builder imports, with no install script, then the script.
  assert.deepEqual(all[2], ["- name: Install dependencies · Instalar as dependências", "run: npm ci --ignore-scripts"]);
  assert.deepEqual(all[3], ["- name: Write the draft of the week · Escrever o rascunho da semana", "run: node scripts/newsletter.mjs"]);
  // The save, line by line: only the draft folder is staged (a new file counts as a change), one commit, then the
  // rebase and the second try of the other data robots. Only a push that went through and carried the run's own commit
  // hands the file and the commit on: the rebase drops the commit when the same draft is already on the branch.
  assert.deepEqual(all[4].slice(0, 3), ["- name: Save if it changed · Salvar se mudou", "id: save", "run: |"]);
  assert.equal(job.runs.length, 3);
  assert.deepEqual(code(job.runs[2].split("\n")), [
    "git add data/newsletter",
    "if git diff --cached --quiet; then",
    'echo "The draft did not change."',
    "exit 0",
    "fi",
    'git config user.name "github-actions[bot]"',
    'git config user.email "41898282+github-actions[bot]@users.noreply.github.com"',
    'git commit -m "chore(newsletter): write the draft of the week"',
    "for tentativa in 1 2; do",
    'if git pull --rebase origin "$GITHUB_REF_NAME" && git push origin "HEAD:$GITHUB_REF_NAME"; then',
    'if [ -n "$(git rev-list FETCH_HEAD..HEAD)" ]; then',
    'echo "file=$(git diff-tree --no-commit-id --name-only -r HEAD -- data/newsletter | head -n 1)" >> "$GITHUB_OUTPUT"',
    'echo "commit=$(git rev-parse HEAD)" >> "$GITHUB_OUTPUT"',
    "fi",
    "exit 0",
    "fi",
    "git rebase --abort 2>/dev/null || true",
    'echo "The push failed (attempt $tentativa)."',
    "done",
    "exit 1",
  ]);

  // The job that tells the curator (R13): after a save only, with the issues and nothing to write in the repository.
  const tell = wf.jobs.tell;
  assert.deepEqual(Object.keys(children(tell.lines)), ["name", "needs", "if", "runs-on", "timeout-minutes", "permissions", "steps"]);
  assert.equal(tell.name, "Tell the curator · Avisar a curadoria");
  assert.deepEqual(tell.needs, ["draft"]);
  assert.equal(tell.if, "needs.draft.outputs.file != ''");
  assert.equal(tell.timeout, "5");
  assert.deepEqual(tell.permissions, { contents: "read", issues: "write" });
  // It installs nothing: a checkout that keeps no token, Node, the step that writes the text and, alone with the token,
  // the step that opens the issue.
  const told = steps(tell).map((s) => code(s.split("\n")));
  assert.equal(told.length, 4);
  pinned(told[0][0], "checkout");
  assert.deepEqual(told[0].slice(1), ["with:", "persist-credentials: false"]);
  pinned(told[1][0], "setup-node");
  assert.deepEqual(told[1].slice(1), ["with:", "node-version: 24", "package-manager-cache: false"]);
  assert.deepEqual(told[2], [
    "- name: Write the notice · Escrever o aviso",
    "env:",
    "FILE: ${{ needs.draft.outputs.file }}",
    "COMMIT: ${{ needs.draft.outputs.commit }}",
    'run: node scripts/newsletter-notice.mjs "$FILE" "$COMMIT" > "$RUNNER_TEMP/aviso.md"',
  ]);
  assert.deepEqual(told[3], [
    "- name: Open the issue · Abrir a issue",
    "env:",
    "GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}",
    'run: node scripts/github.mjs weekly-list newsletter "$RUNNER_TEMP/aviso.md"',
  ]);
  // The only expressions, variables and token of the file, in these places: the job that runs npm ci sees no token
  // but the one its checkout keeps for the push, and a value from the first job reaches a run line only as a variable.
  const exposed = code(wf.lines).filter((l) => /\$\{\{|\bsecrets\b|github\.token|GITHUB_TOKEN|GH_TOKEN|\benv:/.test(l));
  assert.deepEqual(exposed, [
    "file: ${{ steps.save.outputs.file }}",
    "commit: ${{ steps.save.outputs.commit }}",
    "env:",
    "FILE: ${{ needs.draft.outputs.file }}",
    "COMMIT: ${{ needs.draft.outputs.commit }}",
    "env:",
    "GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}",
  ]);
  assert.ok(code(job.lines).every((l) => !/\bsecrets\b|GITHUB_TOKEN|\benv:/.test(l)));
});
test("the ecosystem report: the first day of a quarter, gated, contents only, the check before the save, its own file (ecosystem-report R10)", () => {
  const wf = byFile["ecosystem-report.yml"];
  assert.equal(wf.name, "Ecosystem report · Relatório do ecossistema");
  assert.deepEqual(wf.triggers, ["schedule", "workflow_dispatch"]);
  assert.match(children(wf.on).schedule.lines.join("\n"), /cron: "\d+ 0 1 1,4,7,10 \*"/);
  assert.deepEqual(wf.permissions, { contents: "write" });
  assert.deepEqual(wf.concurrency, { group: "ecosystem-report", "cancel-in-progress": "false" });
  assert.deepEqual(Object.keys(wf.jobs), ["freeze"]);
  const job = wf.jobs.freeze;
  assert.equal(job.if, "github.event_name == 'workflow_dispatch' || vars.SA_AUTOMACAO == 'ligada'");
  assert.equal(job.permissions, null);
  assert.equal(job.timeout, "10");
  // The count, then the test that compares each summary with its numbers, then the commit of the file and nothing else.
  assert.deepEqual(job.runs.slice(0, 3), ["npm ci --ignore-scripts", "node scripts/ecosystem-report.mjs --ended", "node --test tests/test-ecosystem-report.mjs"]);
  assert.equal(job.runs.length, 4);
  assert.deepEqual(job.runs[3].match(/^\s*git add .*$/gm).map((l) => l.trim()), ["git add data/ecosystem-reports.json"]);
  const text = job.lines.join("\n");
  assert.match(text, /fetch-depth: 0/);
  assert.match(text, /package-manager-cache: false/);
  assert.deepEqual(text.match(/uses: [^@\s]+/g), ["uses: actions/checkout", "uses: actions/setup-node"]);
  assert.ok(!/\bsecrets\b|GITHUB_TOKEN|\benv:/.test(text), "no secret");
});
test("a robot that saves catalog data runs npm test first, on what it is about to save (method-gates R23a)", () => {
  for (const [file, name] of [["atualizar-catalogo.yml", "atualizar"], ["seguranca.yml", "varrer"]]) {
    const runs = byFile[file].jobs[name].runs;
    const at = (re) => runs.findIndex((r) => re.test(r));
    const tested = at(/^npm test$/);
    assert.ok(tested > at(/^node scripts\/build\.mjs$/), `${file}: npm test after the catalog build`);
    assert.ok(tested >= 0 && tested < at(/\bgit commit\b/), `${file}: npm test before the commit`);
  }
});
test("the Discord webhook reaches only the steps that run scripts/discord.mjs (gates-and-secrets R8b; discord-notifications R1 to R4)", () => {
  const withKey = workflows.flatMap((wf) => Object.values(wf.jobs).flatMap((job) => steps(job)).filter((s) => s.includes("SA_DISCORD_WEBHOOK")));
  assert.equal(withKey.length, 3, "the showcase, the release and the newsletter");
  for (const step of withKey) assert.match(step, /run: node scripts\/discord\.mjs (?:showcase|release|newsletter) /);
  const passed = workflows.flatMap((wf) => Object.values(wf.jobs).filter((job) => !steps(job).length && job.lines.some((l) => l.includes("SA_DISCORD_WEBHOOK"))));
  assert.equal(passed.length, 1, "only the release hands it to another workflow");
  assert.match(passed[0].lines.join("\n"), /uses: \.\/\.github\/workflows\/publicar-site\.yml/);
});
