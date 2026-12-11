#!/usr/bin/env node
// Tests of the issue that tells the curator a newsletter draft is saved (docs/specs/operations/weekly-newsletter.md R13).
//   node --test tests/test-newsletter-notice.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { noticeBody } from "../scripts/newsletter-notice.mjs";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts", "newsletter-notice.mjs");
const FILE = "data/newsletter/2026-W50.md";
const COMMIT = "8931553eb4e7c8a013357db9d6774fb3d5529db6";
const REPO = "https://github.com/Howlks/specialist-gerenciador";

test("the issue: the file and the commit linked, the steps to publish, English first (R13)", () => {
  const file = `[${FILE}](${REPO}/blob/v3/${FILE})`;
  const commit = `[8931553eb](${REPO}/commit/${COMMIT})`;
  const edit = `${REPO}/edit/v3/${FILE}`;
  assert.equal(
    noticeBody({ file: FILE, commit: COMMIT }),
    [
      `The newsletter draft of week 2026-W50 is saved: ${file}, commit ${commit}.`,
      "",
      "Nothing goes out until a person publishes it. To publish it:",
      "",
      `1. [Edit the file](${edit}) and choose "Create a new branch for this commit and start a pull request". Never commit it to \`v3\` straight away.`,
      "2. Fill in `title` and `titleEn`, read the three sections and add your own text under a `## ` heading of yours.",
      "3. Change `published: false` to `published: true`.",
      '4. Open the pull request, with a title like `chore(newsletter): publish 2026-W50`. If another pull request of yours is open, add the `urgent` label to this one. "Validate" checks the file; merge it with `npm run ship -- <number>`.',
      "",
      "While the file says `published: false`, a later run of the same week rewrites only the generated sections; if that makes your pull request conflict, update its branch.",
      "",
      "---",
      "",
      `O rascunho da newsletter da semana 2026-W50 está salvo: ${file}, commit ${commit}.`,
      "",
      "Nada sai antes de uma pessoa publicar. Para publicar:",
      "",
      `1. [Edite o arquivo](${edit}) e escolha "Create a new branch for this commit and start a pull request". Nunca faça o commit direto no \`v3\`.`,
      "2. Preencha `title` e `titleEn`, leia as três seções e escreva o seu texto sob um título `## ` seu.",
      "3. Troque `published: false` por `published: true`.",
      '4. Abra o pull request, com um título como `chore(newsletter): publish 2026-W50`. Se outro pull request seu estiver aberto, ponha o rótulo `urgent` neste. O "Validate" confere o arquivo; faça o merge com `npm run ship -- <número>`.',
      "",
      "Enquanto o arquivo disser `published: false`, outra rodada da mesma semana reescreve só as seções geradas; se isso deixar o seu pull request em conflito, atualize o branch dele.",
      "",
    ].join("\n"),
  );
});

test("the links follow the repository, the branch and the server the run gives", () => {
  const body = noticeBody({ file: "data/newsletter/2027-W01.md", commit: "a".repeat(40), repo: "Fork/copy", branch: "main", server: "https://git.example" });
  assert.ok(body.startsWith("The newsletter draft of week 2027-W01 is saved: [data/newsletter/2027-W01.md](https://git.example/Fork/copy/blob/main/data/newsletter/2027-W01.md), commit [aaaaaaaaa](https://git.example/Fork/copy/commit/" + "a".repeat(40) + ")."));
  assert.ok(body.includes("(https://git.example/Fork/copy/edit/main/data/newsletter/2027-W01.md)"));
  assert.ok(body.includes("Never commit it to `main` straight away."));
  assert.ok(body.includes("Nunca faça o commit direto no `main`."));
  assert.ok(!body.includes("Howlks") && !body.includes("v3"));
});

test("what the issue does not take: a file outside the drafts, a week that does not exist, a commit that is not a full id", () => {
  const refused = (input, message) => assert.throws(() => noticeBody({ file: FILE, commit: COMMIT, ...input }), message);
  for (const file of ["", "README.md", "data/newsletter/notes.md", "data/newsletter/2026-W54.md", "data/newsletter/2026-W5.md", "data/newsletter/2026-W50.txt", "data/newsletter/../2026-W50.md", "data/newsletter/sub/2026-W50.md", "x/data/newsletter/2026-W50.md", `${FILE}\n`]) {
    refused({ file }, /^Error: not a draft of data\/newsletter\//);
  }
  for (const commit of ["", COMMIT.slice(0, 9), COMMIT.toUpperCase(), `${COMMIT}\n`, `${COMMIT}0`, "--all"]) refused({ commit }, /^Error: not the full id of a commit/);
  for (const repo of ["", "Howlks", "Howlks/a b", "a/b/c", "a/b)[x"]) refused({ repo }, /^Error: not a repository/);
  for (const branch of ["", "v3 x", "v3)", "a\nb"]) refused({ branch }, /^Error: not a branch name/);
  for (const server of ["", "http://github.com", "https://github.com/x", "https://git hub.com"]) refused({ server }, /^Error: not a server address/);
  // The reason names the value refused.
  assert.throws(() => noticeBody({ file: "README.md", commit: COMMIT }), { message: 'not a draft of data/newsletter/: "README.md"' });
});

test("the command: the file and the commit as arguments, the rest from the run; the text on stdout", () => {
  const env = { ...process.env, GITHUB_REPOSITORY: "Fork/copy", GITHUB_REF_NAME: "main", GITHUB_SERVER_URL: "https://git.example" };
  const ok = spawnSync(process.execPath, [SCRIPT, FILE, COMMIT], { encoding: "utf8", env });
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(ok.stdout, noticeBody({ file: FILE, commit: COMMIT, repo: "Fork/copy", branch: "main", server: "https://git.example" }));
  // Outside a run, or a variable set but empty: the repository, the branch and the server of this project.
  const bare = { ...process.env };
  for (const key of ["GITHUB_REPOSITORY", "GITHUB_REF_NAME", "GITHUB_SERVER_URL"]) delete bare[key];
  const empty = { ...process.env, GITHUB_REPOSITORY: "", GITHUB_REF_NAME: "", GITHUB_SERVER_URL: "" };
  for (const outside of [bare, empty]) {
    const run = spawnSync(process.execPath, [SCRIPT, FILE, COMMIT], { encoding: "utf8", env: outside });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stdout, noticeBody({ file: FILE, commit: COMMIT }));
  }
  // A missing or wrong argument: exit 1, the reason, nothing on stdout.
  for (const args of [[], [FILE], [FILE, "abc"], ["README.md", COMMIT], [FILE, COMMIT, "more"]]) {
    const bad = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", env });
    assert.equal(bad.status, 1, args.join(" "));
    assert.equal(bad.stdout, "");
    assert.match(bad.stderr, /^newsletter-notice: .+\n$/);
  }
});
