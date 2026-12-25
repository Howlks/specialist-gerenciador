#!/usr/bin/env node
// The answer to a submission (docs/specs/operations/github-surfaces.md R11): a pack, a profile, a tip or a link sent by its
// form gets one comment that says it arrived, that a person reviews it before it is published, how to change it and how to
// take it back. Fixed text: nothing of the issue goes in it. The claim and the project suggestion have their own answers.
// Usage (the Action runs it with GITHUB_TOKEN and GITHUB_REPOSITORY): node scripts/received.mjs <issue>
import { github, hasLabel, upsertComment } from "./github.mjs";
import { isMain } from "./is-main.mjs";

/** The first line of the robot's one comment. */
export const MARKER = "<!-- specialist-agent-received -->";

/** Each kind by its label: its name in both languages and the form's field that every submission of it has. */
export const KINDS = {
  pack: { en: "pack", pt: "O pack", field: "Setup code · Código do setup" },
  profile: { en: "profile", pt: "O perfil", field: "Profile code · Código do perfil" },
  tip: { en: "tip", pt: "A dica", field: "The tip · A dica" },
  social: { en: "link", pt: "O link", field: "Address · Endereço" },
};

export const receivedText = ({ en, pt }) =>
  [
    MARKER,
    `Your ${en} arrived. A person reviews it before anything is published.`,
    "",
    "- To change it, edit this issue.",
    "- To take it back, close this issue.",
    "",
    "---",
    "",
    `${pt} chegou. Uma pessoa analisa antes de qualquer publicação.`,
    "",
    "- Para mudar, edite esta issue.",
    "- Para retirar, feche esta issue.",
    "",
  ].join("\n");

/** The kind of the submission, or null: not from one of the four forms, closed, already approved, or written by a robot. */
export function submissionKind(issue) {
  if (!issue || issue.pull_request || issue.state !== "open" || issue.user?.type === "Bot" || hasLabel(issue.labels, "approved") || hasLabel(issue.labels, "link-removal")) return null;
  const headings = new Set(String(issue.body ?? "").split(/\r\n?|\n/).filter((l) => l.startsWith("### ")).map((l) => l.slice(4).trim()));
  return Object.keys(KINDS).find((k) => hasLabel(issue.labels, k) && headings.has(KINDS[k].field)) ?? null;
}

/** Comments once; run again, the same comment is brought up to date. */
export async function answer(gh, number) {
  const kind = submissionKind(await gh.issue(number));
  return kind ? upsertComment(gh, number, receivedText(KINDS[kind]), MARKER) : null;
}

if (isMain(import.meta.url)) {
  const number = Number(process.argv[2]);
  try {
    if (!Number.isInteger(number) || number < 1) throw new Error("issue number missing");
    const done = await answer(github({ token: process.env.GITHUB_TOKEN || "", repo: process.env.GITHUB_REPOSITORY || undefined }), number);
    console.log(done ? `Comment ${done} on issue #${number}.` : `Issue #${number} is not a submission that waits for a review: no comment.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
