#!/usr/bin/env node
// The issue that tells the curator a newsletter draft is saved (docs/specs/operations/weekly-newsletter.md R13): the link
// to the file and to the commit that saved it, and the steps to publish it, English first. It installs nothing and uses
// no network: the Action runs it in a job that only has the issues, then posts the text with scripts/github.mjs.
//
// Usage (the Action gives the repository, the branch and the server through its own variables):
//   node scripts/newsletter-notice.mjs <data/newsletter/<week>.md> <commit>   prints the text of the issue
import { NEWSLETTER_WEEK_RE } from "../packages/core/src/newsletter.ts";
import { DEFAULT_REPO } from "./github.mjs";
import { isMain } from "./is-main.mjs";

const FILE_RE = /^data\/newsletter\/([^/]+)\.md$/;
const COMMIT_RE = /^[0-9a-f]{40}$/;
const REPO_RE = /^[\w.-]+\/[\w.-]+$/;
const BRANCH_RE = /^[\w./-]+$/;
const SERVER_RE = /^https:\/\/[\w.-]+(?::\d+)?$/;

/**
 * The text of the issue. Every value goes into a link, so each one is checked first: a file of the drafts folder named
 * after an ISO week, the full id of a commit, and a repository, a branch and a server that cannot break a link. Throws
 * with the reason otherwise.
 */
export function noticeBody({ file, commit, repo = DEFAULT_REPO, branch = "v3", server = "https://github.com" }) {
  const week = FILE_RE.exec(String(file ?? ""))?.[1];
  if (!week || !NEWSLETTER_WEEK_RE.test(week)) throw new Error(`not a draft of data/newsletter/: ${JSON.stringify(file)}`);
  if (!COMMIT_RE.test(String(commit ?? ""))) throw new Error(`not the full id of a commit: ${JSON.stringify(commit)}`);
  if (!REPO_RE.test(String(repo ?? ""))) throw new Error(`not a repository: ${JSON.stringify(repo)}`);
  if (!BRANCH_RE.test(String(branch ?? ""))) throw new Error(`not a branch name: ${JSON.stringify(branch)}`);
  if (!SERVER_RE.test(String(server ?? ""))) throw new Error(`not a server address: ${JSON.stringify(server)}`);
  const base = `${server}/${repo}`;
  const saved = `[${file}](${base}/blob/${branch}/${file}), commit [${commit.slice(0, 9)}](${base}/commit/${commit})`;
  const edit = `${base}/edit/${branch}/${file}`;
  const choice = '"Create a new branch for this commit and start a pull request"';
  return [
    `The newsletter draft of week ${week} is saved: ${saved}.`,
    "",
    "Nothing goes out until a person publishes it. To publish it:",
    "",
    `1. [Edit the file](${edit}) and choose ${choice}. Never commit it to \`${branch}\` straight away.`,
    "2. Fill in `title` and `titleEn`, read the three sections and add your own text under a `## ` heading of yours.",
    "3. Change `published: false` to `published: true`.",
    `4. Open the pull request, with a title like \`chore(newsletter): publish ${week}\`. If another pull request of yours is open, add the \`urgent\` label to this one. "Validate" checks the file; merge it with \`npm run ship -- <number>\`.`,
    "",
    "While the file says `published: false`, a later run of the same week rewrites only the generated sections; if that makes your pull request conflict, update its branch.",
    "",
    "---",
    "",
    `O rascunho da newsletter da semana ${week} está salvo: ${saved}.`,
    "",
    "Nada sai antes de uma pessoa publicar. Para publicar:",
    "",
    `1. [Edite o arquivo](${edit}) e escolha ${choice}. Nunca faça o commit direto no \`${branch}\`.`,
    "2. Preencha `title` e `titleEn`, leia as três seções e escreva o seu texto sob um título `## ` seu.",
    "3. Troque `published: false` por `published: true`.",
    `4. Abra o pull request, com um título como \`chore(newsletter): publish ${week}\`. Se outro pull request seu estiver aberto, ponha o rótulo \`urgent\` neste. O "Validate" confere o arquivo; faça o merge com \`npm run ship -- <número>\`.`,
    "",
    "Enquanto o arquivo disser `published: false`, outra rodada da mesma semana reescreve só as seções geradas; se isso deixar o seu pull request em conflito, atualize o branch dele.",
    "",
  ].join("\n");
}

/** Exit code: 0 the text is on stdout; 1 a missing or wrong argument, with the reason on stderr. */
export function main(argv = process.argv.slice(2), env = process.env, { out = (s) => process.stdout.write(s), err = (s) => process.stderr.write(s) } = {}) {
  try {
    if (argv.length !== 2) throw new Error("usage: node scripts/newsletter-notice.mjs <data/newsletter/<week>.md> <commit>");
    out(noticeBody({ file: argv[0], commit: argv[1], repo: env.GITHUB_REPOSITORY || undefined, branch: env.GITHUB_REF_NAME || undefined, server: env.GITHUB_SERVER_URL || undefined }));
    return 0;
  } catch (e) {
    err(`newsletter-notice: ${e.message}\n`);
    return 1;
  }
}

if (isMain(import.meta.url)) process.exitCode = main();
