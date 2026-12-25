// The evaluations of data/evaluations.json (core/eval-score.md): what a valid one has, and the field the build writes on the
// item. Curation writes the file from real measurements; the build calls no model and no network because of it.
import { COMMIT_RE } from "../packages/core/src/pinning.ts";

const FIELDS = ["task", "taskEn", "model", "evaluatedOn", "commit", "runs", "without", "with"];
const isMap = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const isText = (v, min, max) => typeof v === "string" && v.trim().length >= min && v.trim().length <= max;
const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const within = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

/** The problems of data/evaluations.json against the catalog's items; none when the file does not exist. */
export function evaluationProblems(evaluations, items) {
  if (evaluations === undefined) return [];
  if (!isMap(evaluations) || evaluations.version !== 1 || !isMap(evaluations.items)) return ["data/evaluations.json: needs version 1 and an items object"];
  const errors = [];
  const kinds = new Map((Array.isArray(items) ? items : []).map((m) => [m?.id, m?.kind]));
  for (const k of Object.keys(evaluations)) if (!["version", "items"].includes(k)) errors.push(`data/evaluations.json: unknown field "${k}"`);
  for (const [id, e] of Object.entries(evaluations.items)) {
    const where = `evaluation ${id}`;
    if (!kinds.has(id)) errors.push(`${where}: no item with this id`);
    else if (kinds.get(id) !== "skill") errors.push(`${where}: only a skill is evaluated, and this item is "${kinds.get(id)}"`);
    if (!isMap(e)) {
      errors.push(`${where}: not an object`);
      continue;
    }
    for (const k of Object.keys(e)) if (!FIELDS.includes(k)) errors.push(`${where}: unknown field "${k}"`);
    for (const k of ["task", "taskEn"]) if (!isText(e[k], 20, 500)) errors.push(`${where}: "${k}" needs 20 to 500 characters`);
    if (!isText(e.model, 1, 80)) errors.push(`${where}: "model" needs 1 to 80 characters`);
    if (!isDay(e.evaluatedOn)) errors.push(`${where}: "evaluatedOn" is a date, AAAA-MM-DD`);
    if (typeof e.commit !== "string" || !COMMIT_RE.test(e.commit)) errors.push(`${where}: "commit" is a full commit, 40 lowercase hex characters`);
    if (!within(e.runs, 5, 100)) errors.push(`${where}: "runs" is an integer from 5 to 100`);
    for (const k of ["without", "with"]) {
      const side = e[k];
      if (!isMap(side) || !within(side.success, 0, 100) || !within(side.tokens, 1, Number.MAX_SAFE_INTEGER) || Object.keys(side).length !== 2)
        errors.push(`${where}: "${k}" is { success (0 to 100), tokens (above 0) }`);
    }
  }
  return errors;
}

/** The `evaluation` field of an item: the measured one plus its gain, or undefined. */
export function evaluationField(evaluations, id) {
  const e = evaluations && Object.hasOwn(evaluations.items, id) ? evaluations.items[id] : undefined;
  return e && { ...e, gain: e.with.success - e.without.success };
}
