#!/usr/bin/env node
// quote-builder: turns a quote request into a quote file, with every price read from the business facts file and every
// sum computed here, never by the agent. Only Node's own modules; it reads two local files and writes two new ones.
//
// Usage: node quote.mjs <request.json>
//   The request names the facts file, the customer, the date, the items (by their exact name in the price table) and
//   the quantities. Prices never come from the request: an item missing from the table, or priced "a confirmar",
//   stays "a confirmar" and so does the total.
// Writes orcamento-<customer>-<YYYY-MM-DD>.md and .html next to the request, with -2, -3 when a name is taken, never
// over a file that exists. Exits with 1 and writes nothing when the request is wrong.
import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const FOOTER = "Orçamento, não é nota fiscal.";
export const TO_CONFIRM = "a confirmar";
/** The validity the Consumer Defence Code gives a service quote when nothing else was agreed (Lei 8.078/1990, art. 40, § 1º). */
export const DEFAULT_VALID_DAYS = 10;

const isToConfirm = (v) => String(v ?? "").trim().toLowerCase().startsWith(TO_CONFIRM);

/** A Brazilian money text ("R$ 1.234,56", "1234,56", "150") as whole cents, or null when it is not a plain amount. */
export function parseMoney(text) {
  let s = String(text ?? "").replace(/R\$/gi, "").replace(/\s+/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

/** Whole cents as "R$ 1.234,56". */
export function formatMoney(cents) {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}R$ ${whole},${String(abs % 100).padStart(2, "0")}`;
}

/** A quantity as thousandths (2.5 becomes 2500), or null unless it is a positive number with at most 3 decimals. */
export function parseQty(value) {
  const n = typeof value === "number" ? value : Number(String(value ?? "").replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return null;
  const milli = Math.round(n * 1000);
  return Math.abs(milli - n * 1000) < 1e-6 ? milli : null;
}

const formatQty = (milli) => String(milli / 1000).replace(".", ",");
const key = (s) => String(s ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const cells = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

/**
 * The facts file read as data: the `- Label: value` lines (labels in lower case) and the rows of the table under
 * "## Preços" (Item | Unidade | Preço | Observação).
 */
export function parseFacts(text) {
  const fields = {};
  const prices = new Map();
  let section = "";
  let header = null;
  for (const raw of String(text).replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    if (line.startsWith("#")) {
      section = key(line.replace(/^#+/, ""));
      header = null;
      continue;
    }
    const field = /^[-*] +([^:\s][^:]*):(.*)$/.exec(line);
    if (field && !line.startsWith("|")) {
      fields[key(field[1])] = field[2].trim();
      continue;
    }
    if (!section.startsWith("preços") || !line.startsWith("|")) continue;
    const row = cells(line);
    if (!header) {
      header = row.map(key);
      continue;
    }
    if (row.every((c) => /^:?-+:?$/.test(c))) continue;
    const at = (name) => row[header.findIndex((h) => h.startsWith(name))] ?? "";
    const item = at("item");
    if (item) prices.set(key(item), { item, unit: at("unidade"), price: at("preço"), note: at("observa") });
  }
  return { fields, prices };
}

/** "YYYY-MM-DD" plus whole days, as "YYYY-MM-DD". */
export function addDays(iso, days) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
const brDate = (iso) => iso.split("-").reverse().join("/");
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const slug = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join("-")
    .slice(0, 40) || "cliente";

/**
 * Builds the quote from the request and the facts. Returns { errors } or the quote with the lines, the sums in cents
 * and what is still to confirm. Each sum is computed twice, in two orders, and must agree.
 */
export function buildQuote(request, factsText) {
  const errors = [];
  const { fields, prices } = parseFacts(factsText);
  const date = request.date ?? todayIso();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T12:00:00Z`))) errors.push(`date "${date}" is not YYYY-MM-DD`);
  if (!String(request.customer ?? "").trim()) errors.push('"customer" is missing');
  if (!Array.isArray(request.items) || !request.items.length) errors.push('"items" is empty');
  for (const banned of ["price", "unitPrice", "preco", "preço", "total"]) {
    for (const it of request.items ?? []) if (it && Object.hasOwn(it, banned)) errors.push(`item "${it.item}": "${banned}" is not accepted; prices come only from the facts file`);
  }
  const toConfirm = [];
  const lines = [];
  for (const [n, it] of (request.items ?? []).entries()) {
    const qty = parseQty(it?.qty);
    if (qty === null) {
      errors.push(`item ${n + 1} ("${it?.item}"): qty must be a positive number with at most 3 decimals`);
      continue;
    }
    const row = prices.get(key(it.item));
    const unitCents = row && !isToConfirm(row.price) ? parseMoney(row.price) : null;
    if (!row) toConfirm.push(`"${it.item}" is not in the price table`);
    else if (unitCents === null) toConfirm.push(`"${row.item}" has no price in the price table ("${row.price}")`);
    const lineCents = unitCents === null ? null : Math.round((qty * unitCents) / 1000);
    lines.push({ item: row?.item ?? it.item, unit: row?.unit || "un", note: it.note ?? row?.note ?? "", qty, unitCents, lineCents });
  }
  const pct = Number(request.discountPercent ?? 0);
  const maxText = fields["desconto máximo (%)"];
  const max = maxText === undefined || isToConfirm(maxText) ? null : Number(String(maxText).replace(",", "."));
  if (!Number.isFinite(pct) || pct < 0 || pct >= 100) errors.push(`discountPercent ${request.discountPercent} is not between 0 and 100`);
  else if (pct > 0 && (max === null || !Number.isFinite(max))) errors.push('a discount needs "Desconto máximo (%)" in the facts file');
  else if (pct > max) errors.push(`discountPercent ${pct} is above the facts file's "Desconto máximo (%)" (${max})`);
  if (errors.length) return { errors };

  const known = lines.every((l) => l.lineCents !== null);
  let subtotal = null;
  if (known) {
    subtotal = lines.reduce((s, l) => s + l.lineCents, 0);
    const again = [...lines].reverse().reduce((s, l) => s + Math.round((l.qty * l.unitCents) / 1000), 0);
    if (again !== subtotal) return { errors: [`the two sums differ (${subtotal} and ${again} cents)`] };
  }
  const discount = subtotal === null ? null : Math.round((subtotal * pct) / 100);
  const total = subtotal === null ? null : subtotal - discount;
  if (total !== null && total + discount !== subtotal) return { errors: ["the total does not add back to the subtotal"] };

  const daysText = fields["validade do orçamento (dias)"];
  const days = daysText && !isToConfirm(daysText) && /^\d+$/.test(daysText.trim()) ? Number(daysText) : null;
  const field = (name) => {
    const v = fields[name];
    if (v === undefined || v === "" || isToConfirm(v)) {
      toConfirm.push(`"${name}" in the facts file`);
      return TO_CONFIRM;
    }
    return v;
  };
  return {
    errors: [],
    business: field("nome"),
    document: fields["documento no orçamento"] && !isToConfirm(fields["documento no orçamento"]) ? fields["documento no orçamento"] : null,
    contact: fields["contato no orçamento"] && !isToConfirm(fields["contato no orçamento"]) ? fields["contato no orçamento"] : null,
    customer: String(request.customer).trim(),
    date,
    validDays: days ?? DEFAULT_VALID_DAYS,
    validDefault: days === null,
    validUntil: addDays(date, days ?? DEFAULT_VALID_DAYS),
    lines,
    discountPercent: pct,
    subtotal,
    discount,
    total,
    payment: field("formas de pagamento"),
    deadline: field("prazo de entrega ou execução"),
    notes: Array.isArray(request.notes) ? request.notes.map(String) : [],
    toConfirm,
  };
}

const money = (c) => (c === null ? TO_CONFIRM : formatMoney(c));
const validLine = (q) =>
  `${brDate(q.validUntil)} (${q.validDays} dias${q.validDefault ? `; o arquivo de fatos não define a validade, então vale o prazo de ${DEFAULT_VALID_DAYS} dias do Código de Defesa do Consumidor, art. 40, § 1º` : ""})`;

/** The quote as Markdown, in Brazilian Portuguese. */
export function toMarkdown(q) {
  const out = [];
  if (q.toConfirm.length) out.push(`> **Rascunho: há itens ${TO_CONFIRM}.** Confira antes de enviar ao cliente.`, "");
  out.push(`# Orçamento — ${q.business}`, "");
  if (q.document) out.push(`Documento: ${q.document}  `);
  if (q.contact) out.push(`Contato: ${q.contact}  `);
  out.push(`Cliente: ${q.customer}  `, `Data: ${brDate(q.date)}  `, `Válido até: ${validLine(q)}`, "");
  out.push("| # | Item | Qtd. | Unidade | Preço unitário | Total |", "|---|---|---|---|---|---|");
  q.lines.forEach((l, i) => out.push(`| ${i + 1} | ${l.item}${l.note ? ` (${l.note})` : ""} | ${formatQty(l.qty)} | ${l.unit} | ${money(l.unitCents)} | ${money(l.lineCents)} |`));
  out.push("", `- Subtotal: ${money(q.subtotal)}`);
  if (q.discountPercent > 0) out.push(`- Desconto (${String(q.discountPercent).replace(".", ",")}%): ${q.discount === null ? TO_CONFIRM : formatMoney(-q.discount)}`);
  out.push(`- **Total: ${money(q.total)}**`, "", `Formas de pagamento: ${q.payment}  `, `Prazo de entrega ou execução: ${q.deadline}`, "");
  if (q.notes.length) out.push("## Observações", "", ...q.notes.map((n) => `- ${n}`), "");
  out.push(`**${FOOTER}**`, "");
  return out.join("\n");
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** The same quote as a page to print or save as PDF from the browser (Ctrl+P, "Salvar como PDF"). */
export function toHtml(q) {
  const rows = q.lines
    .map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.item)}${l.note ? ` <small>(${esc(l.note)})</small>` : ""}</td><td class="n">${esc(formatQty(l.qty))}</td><td>${esc(l.unit)}</td><td class="n">${esc(money(l.unitCents))}</td><td class="n">${esc(money(l.lineCents))}</td></tr>`)
    .join("\n");
  const discount = q.discountPercent > 0 ? `<tr><td colspan="5">Desconto (${esc(String(q.discountPercent).replace(".", ","))}%)</td><td class="n">${esc(q.discount === null ? TO_CONFIRM : formatMoney(-q.discount))}</td></tr>` : "";
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Orçamento — ${esc(q.business)} — ${esc(q.customer)}</title>
<style>
body { font-family: system-ui, sans-serif; color: #111; max-width: 760px; margin: 32px auto; padding: 0 16px; }
table { width: 100%; border-collapse: collapse; margin: 16px 0; }
th, td { border-bottom: 1px solid #ccc; padding: 6px 4px; text-align: left; vertical-align: top; }
.n { text-align: right; white-space: nowrap; }
.total td { font-weight: 700; border-bottom: 2px solid #111; }
.draft { border: 2px solid #b00; padding: 8px; color: #b00; }
.footer { margin-top: 24px; font-weight: 700; }
.hint { color: #555; font-size: 14px; }
@media print { .hint { display: none; } }
</style>
</head>
<body>
${q.toConfirm.length ? `<p class="draft">Rascunho: há itens ${TO_CONFIRM}. Confira antes de enviar ao cliente.</p>\n` : ""}<p class="hint">Para salvar em PDF: Ctrl+P (no Mac, Cmd+P) e "Salvar como PDF".</p>
<h1>Orçamento — ${esc(q.business)}</h1>
<p>${q.document ? `Documento: ${esc(q.document)}<br>` : ""}${q.contact ? `Contato: ${esc(q.contact)}<br>` : ""}Cliente: ${esc(q.customer)}<br>Data: ${esc(brDate(q.date))}<br>Válido até: ${esc(validLine(q))}</p>
<table>
<thead><tr><th>#</th><th>Item</th><th class="n">Qtd.</th><th>Unidade</th><th class="n">Preço unitário</th><th class="n">Total</th></tr></thead>
<tbody>
${rows}
<tr><td colspan="5">Subtotal</td><td class="n">${esc(money(q.subtotal))}</td></tr>
${discount}<tr class="total"><td colspan="5">Total</td><td class="n">${esc(money(q.total))}</td></tr>
</tbody>
</table>
<p>Formas de pagamento: ${esc(q.payment)}<br>Prazo de entrega ou execução: ${esc(q.deadline)}</p>
${q.notes.length ? `<h2>Observações</h2>\n<ul>${q.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>\n` : ""}<p class="footer">${esc(FOOTER)}</p>
</body>
</html>
`;
}

/** Writes the .md and the .html under the first free name: the file is opened with "wx", so nothing is ever replaced. */
export function writeNew(dir, base, contents) {
  for (let n = 1; n < 1000; n++) {
    const stem = join(dir, n === 1 ? base : `${base}-${n}`);
    try {
      writeFileSync(`${stem}.md`, contents.md, { flag: "wx" });
    } catch (err) {
      if (err.code === "EEXIST") continue;
      throw err;
    }
    try {
      writeFileSync(`${stem}.html`, contents.html, { flag: "wx" });
    } catch (err) {
      // The .md written a moment ago is this run's own file; a page of that name already exists, so try the next name.
      unlinkSync(`${stem}.md`);
      if (err.code === "EEXIST") continue;
      throw err;
    }
    return stem;
  }
  throw new Error("no free file name");
}

export function main(argv) {
  const file = argv[0];
  if (!file) {
    console.error("usage: node quote.mjs <request.json>");
    return 1;
  }
  const requestPath = resolve(file);
  let request;
  try {
    request = JSON.parse(readFileSync(requestPath, "utf8"));
  } catch (err) {
    console.error(`cannot read ${basename(requestPath)}: ${err.message}`);
    return 1;
  }
  const factsPath = resolve(dirname(requestPath), String(request.facts ?? "fatos-do-negocio.md"));
  let factsText;
  try {
    factsText = readFileSync(factsPath, "utf8");
  } catch (err) {
    console.error(`cannot read the facts file ${factsPath}: ${err.message}`);
    return 1;
  }
  const q = buildQuote(request, factsText);
  if (q.errors.length) {
    console.error("Nothing was written:\n- " + q.errors.join("\n- "));
    return 1;
  }
  const stem = writeNew(dirname(requestPath), `orcamento-${slug(q.customer)}-${q.date}`, { md: toMarkdown(q), html: toHtml(q) });
  console.log(`Wrote ${stem}.md and ${stem}.html`);
  console.log(`Subtotal ${money(q.subtotal)} · discount ${q.discount === null ? TO_CONFIRM : formatMoney(q.discount)} · total ${money(q.total)} · valid until ${brDate(q.validUntil)}`);
  if (q.toConfirm.length) console.log("To confirm before sending:\n- " + q.toConfirm.join("\n- "));
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
