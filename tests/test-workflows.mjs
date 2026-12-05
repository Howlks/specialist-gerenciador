// The GitHub Actions workflows, read as text: gates, pinned actions, permissions, concurrency, bot pushes and secrets.
// docs/specs/operations/gates-and-secrets.md (R1 to R4, R17 to R19, R24 to R27) and community-showcase.md (R12 to R18).
// Nothing here runs a workflow: the files are parsed with a small reader for the subset of YAML they use.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const DIR = new URL("../.github/workflows/", import.meta.url);
const GATE = "vars.SA_AUTOMACAO == 'ligada'";
const DISPATCH_FIRST = /github\.event_name == 'workflow_dispatch' \|\|/;
// Triggers that start a run with nobody asking: these need the gate (R1, R2).
const AUTOMATIC = new Set(["push", "schedule", "issues", "issue_comment", "workflow_run", "release", "pull_request_target", "discussion"]);
// R19: "Segurança do código" is gated by the repository being public, not by SA_AUTOMACAO.
const OTHER_GATES = { "codigo.yml": "github.event.repository.visibility == 'public'" };
// R25: the release does not retry; after its pull it checks the tested commit again and stops otherwise.
const NO_RETRY = new Set(["lancar-versao.yml"]);
// R1: the workflows whose automatic runs wait for SA_AUTOMACAO.
const GATED = ["atualizar-catalogo.yml", "comunidade.yml", "descobrir-projetos.yml", "lancar-versao.yml", "publicar-site.yml", "seguranca.yml"];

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
  const text = readFileSync(new URL(file, DIR), "utf8");
  const lines = text.split(/\r?\n/);
  const top = children(lines);
  const on = top.on ?? top['"on"'];
  const triggers = on.value ? list(on.value) : Object.keys(children(on.lines));
  const jobs = {};
  for (const [name, job] of Object.entries(children(top.jobs?.lines ?? []))) {
    const keys = children(job.lines);
    const perms = keys.permissions ? children(keys.permissions.lines) : null;
    jobs[name] = {
      if: keys.if ? keys.if.value : "",
      needs: keys.needs ? list(keys.needs.value) : [],
      permissions: perms && Object.fromEntries(Object.entries(perms).map(([k, v]) => [k, v.value])),
      uses: keys.uses?.value ?? "",
      environment: keys.environment?.value ?? "",
      timeout: keys["timeout-minutes"]?.value ?? "",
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

// A job is gated when its condition carries the gate, or when it needs a gated job and does not run after a skip.
// With always(), it must still require a gated job's success (`inputs.*` only has values on Run workflow or a call).
function gatedJobs(wf) {
  const own = OTHER_GATES[wf.file] ?? GATE;
  const gated = new Set();
  let changed = true;
  while (changed) {
    changed = false;
    for (const [name, job] of Object.entries(wf.jobs)) {
      if (gated.has(name)) continue;
      const viaNeeds = job.needs.some((n) => gated.has(n)) && (
        !/always\(\)|failure\(\)|cancelled\(\)/.test(job.if)
        || job.needs.some((n) => gated.has(n) && job.if.includes(`needs.${n}.result == 'success'`))
      );
      if (job.if.includes(own) || viaNeeds) { gated.add(name); changed = true; }
    }
  }
  return gated;
}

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
  assert.deepEqual(Object.keys(byFile["lancar-versao.yml"].jobs), ["versao", "pacote", "testar", "instalacao", "lancar", "npm", "site"]);
});

test("every workflow declares its permissions (gates-and-secrets R26)", () => {
  for (const wf of workflows) assert.ok(wf.permissions && Object.keys(wf.permissions).length, `${wf.file} has no top-level permissions`);
});

test("automatic runs carry the gate and Run workflow stays free (gates-and-secrets R1, R2, R4, R19)", () => {
  const withGate = [];
  for (const wf of workflows) {
    const gated = gatedJobs(wf);
    if (Object.values(wf.jobs).some((j) => j.if.includes(GATE))) withGate.push(wf.file);
    if (!wf.triggers.some((t) => AUTOMATIC.has(t))) continue;
    for (const [name, job] of Object.entries(wf.jobs)) {
      if (writes(wf, job) || job.uses.includes("publicar-site")) {
        assert.ok(gated.has(name), `${wf.file} job ${name} writes on an automatic trigger without the gate`);
      }
      if (job.if.includes(GATE) && wf.triggers.includes("workflow_dispatch")) {
        assert.match(job.if, DISPATCH_FIRST, `${wf.file} job ${name}: Run workflow must not need the gate`);
      }
    }
  }
  assert.deepEqual(withGate.sort(), GATED);
  // R19: CodeQL and Scorecard wait for a public repository; Scorecard skips pull requests.
  const code = byFile["codigo.yml"];
  for (const job of Object.values(code.jobs)) assert.ok(job.if.includes(OTHER_GATES["codigo.yml"]));
  assert.match(code.jobs.scorecard.if, /github\.event_name != 'pull_request'/);
  // R4: the pull request check of "Segurança do catálogo" only reads.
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

test("the site is published after the showcase and the catalog only on success, with the gate (R17; community-showcase R18)", () => {
  const site = byFile["publicar-site.yml"];
  const wr = children(children(site.on).workflow_run.lines);
  const names = list(wr.workflows.value);
  assert.deepEqual(names.sort(), [byFile["atualizar-catalogo.yml"].name, byFile["comunidade.yml"].name].sort());
  for (const n of names) assert.ok(workflows.some((w) => w.name === n), `"${n}" is not the name of a workflow`);
  assert.deepEqual(list(wr.types.value), ["completed"]);
  const job = site.jobs.publicar;
  assert.ok(job.if.includes(GATE));
  assert.match(job.if, /github\.event_name != 'workflow_run' \|\| github\.event\.workflow_run\.conclusion == 'success'/);
  // The showcase push itself does not publish: its data file is under data/**, but the push is made with GITHUB_TOKEN,
  // which starts no workflow, so the workflow_run above is the only path (community-showcase R18).
  assert.ok(site.triggers.includes("workflow_run"));
});

test("the showcase: triggers, permissions, limit and concurrency (community-showcase R12, R16)", () => {
  const wf = byFile["comunidade.yml"];
  const on = children(wf.on);
  assert.deepEqual(list(children(on.issues.lines).types.value), ["labeled", "unlabeled", "edited", "closed", "reopened"]);
  assert.match(on.schedule.lines.join("\n"), /cron: "23 8 \* \* \*"/);
  assert.deepEqual(wf.permissions, { contents: "write", issues: "write" });
  assert.equal(wf.jobs.vitrine.timeout, "10");
  assert.deepEqual(wf.concurrency, { group: "comunidade", "cancel-in-progress": "false" });
  assert.match(wf.jobs.vitrine.if, /^\(github\.event_name == 'workflow_dispatch' \|\| vars\.SA_AUTOMACAO == 'ligada'\)/);
  assert.match(wf.jobs.vitrine.if, /github\.event\.action == 'unlabeled' && github\.event\.label\.name == 'pack'/);
});

test("a workflow that pushes has a concurrency group that does not cancel (gates-and-secrets R26)", () => {
  let pushing = 0;
  for (const wf of workflows) {
    const pushes = Object.values(wf.jobs).some((j) => j.runs.some((r) => /\bgit push\b/.test(r)))
      || /uses:\s*JamesIves\/github-pages-deploy-action@/.test(wf.text);
    if (!pushes) continue;
    pushing++;
    assert.ok(wf.concurrency?.group, `${wf.file} pushes without a concurrency group`);
    assert.equal(wf.concurrency["cancel-in-progress"], "false", `${wf.file} must not cancel a run that may be pushing`);
  }
  assert.ok(pushing >= 5, `only ${pushing} pushing workflows found`);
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
        assert.match(script, /for (\w+) in 1 2; do\n\s*if git pull --rebase origin "\$GITHUB_REF_NAME" && git push origin "HEAD:\$GITHUB_REF_NAME"; then\n\s*exit 0\n\s*fi\n\s*git rebase --abort 2>\/dev\/null \|\| true\n[\s\S]*?done\n\s*exit 1/, `${where} must retry the push once`);
      }
    }
  }
  assert.equal(found, 4, "the three data robots and the release push");
});

test("no secret, token or event data in a run line (gates-and-secrets R27; community-showcase R14)", () => {
  for (const wf of workflows) {
    for (const [name, job] of Object.entries(wf.jobs)) {
      for (const script of job.runs) {
        for (const expr of script.match(/\$\{\{[\s\S]*?\}\}/g) ?? []) {
          assert.doesNotMatch(expr, /secrets\.|github\.token|github\.event\./, `${wf.file} job ${name} puts ${expr} in a run line`);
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
