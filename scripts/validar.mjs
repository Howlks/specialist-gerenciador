#!/usr/bin/env node
// Confere se o catálogo está consistente antes de gerar o site.
// Uso: node scripts/validar.mjs  (sai com erro se achar problema)
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const TIPOS_INSTALACAO = {
  cmd: (i) => Array.isArray(i.c) && i.c.length > 0 && i.c.every((c) => typeof c === "string" && c.trim()),
  one: (i) => typeof i.win === "string" && typeof i.mac === "string",
  open: (i) => [i.win, i.mac].some((u) => typeof u === "string" && u.startsWith("https://")),
  info: (i) => typeof i.msg === "string" && i.msg.trim(),
  pip: (i) => typeof i.dir === "string" && typeof i.pkgs === "string",
  repo: (i) => typeof i.url === "string" && i.url.startsWith("https://") && typeof i.dir === "string",
  skilldir: (i) => typeof i.url === "string" && i.url.startsWith("https://") && typeof i.dir === "string",
};
const OBRIGATORIOS = ["id", "name", "repo", "kind", "cats", "env", "sub", "what", "lvl", "i", "run"];

// Uso avançado: item ou pack com "avancado": 1 mostra o aviso de risco ("risco", e "rede" quando ele abre uma porta
// na rede) no site, no gerenciador e no terminal antes de instalar. Os dois textos vêm em português e em inglês.
const texto = (x) => typeof x === "string" && x.trim().length >= 20 && x.length <= 500;
export function validarAvancado(o, onde) {
  const erros = [];
  const marcado = o.avancado !== undefined;
  if (marcado && o.avancado !== 1 && o.avancado !== true) erros.push(`${onde}: "avancado" precisa ser 1`);
  for (const campo of ["risco", "rede"]) {
    const pt = o[campo];
    const en = o.en?.[campo];
    if (pt === undefined && en === undefined) continue;
    if (!marcado) erros.push(`${onde}: "${campo}" só vale com "avancado": 1`);
    if (!texto(pt)) erros.push(`${onde}: "${campo}" precisa de um texto de 20 a 500 letras`);
    if (!texto(en)) erros.push(`${onde}: falta "en.${campo}" (o aviso em inglês)`);
  }
  if (marcado && o.risco === undefined) erros.push(`${onde}: uso avançado sem o aviso "risco"`);
  return erros;
}

export function validarCatalogo({ catalogo, estatisticas }) {
  const erros = [];
  const ids = new Set();
  // Cada ferramenta do computador precisa da explicação que aparece no "?" do app (em português e em inglês)
  for (const n of Object.keys(catalogo.prerequisitos || {})) {
    if (!String(catalogo.prerequisitosInfo?.[n] || "").trim()) erros.push(`pré-requisito ${n}: falta a explicação em prerequisitosInfo`);
    if (catalogo.en?.prerequisitos && !String(catalogo.en?.prerequisitosInfo?.[n] || "").trim()) erros.push(`pré-requisito ${n}: falta a explicação em inglês em en.prerequisitosInfo`);
  }
  for (const item of catalogo.itens) {
    const onde = `item ${item.id || "(sem id)"}`;
    for (const campo of OBRIGATORIOS) if (item[campo] === undefined || item[campo] === "") erros.push(`${onde}: falta "${campo}"`);
    if (ids.has(item.id)) erros.push(`${onde}: id repetido`);
    ids.add(item.id);
    if (!/^[\w.-]+\/[\w.-]+$/.test(item.repo || "")) erros.push(`${onde}: repo inválido "${item.repo}"`);
    if (!catalogo.tipos[item.kind]) erros.push(`${onde}: tipo desconhecido "${item.kind}"`);
    for (const c of item.cats || []) if (!catalogo.categorias[c]) erros.push(`${onde}: categoria desconhecida "${c}"`);
    for (const e of item.env || []) if (!catalogo.ambientes[e]) erros.push(`${onde}: ambiente desconhecido "${e}"`);
    for (const n of item.need || []) if (!catalogo.prerequisitos[n]) erros.push(`${onde}: pré-requisito desconhecido "${n}"`);
    // "Mais detalhes" do Meu setup: poderes (2 a 4 frases curtas, em português e inglês) e vídeo do YouTube
    const frases = (l) => Array.isArray(l) && l.length >= 2 && l.length <= 4 && l.every((x) => typeof x === "string" && x.trim() && x.length <= 120);
    if (item.poderes !== undefined && !frases(item.poderes)) erros.push(`${onde}: "poderes" precisa ter de 2 a 4 frases curtas`);
    if (item.en?.poderes !== undefined && !frases(item.en.poderes)) erros.push(`${onde}: "en.poderes" precisa ter de 2 a 4 frases curtas`);
    if (item.video !== undefined && !/^https:\/\/(www\.youtube\.com\/watch\?v=|youtu\.be\/)[\w-]{11}$/.test(item.video)) erros.push(`${onde}: "video" precisa ser um link do YouTube`);
    const verifica = TIPOS_INSTALACAO[item.i?.t];
    if (!verifica) erros.push(`${onde}: instalação de tipo desconhecido "${item.i?.t}"`);
    else if (!verifica(item.i)) erros.push(`${onde}: instalação "${item.i.t}" incompleta`);
    if (estatisticas && !estatisticas.repos[item.repo]) erros.push(`${onde}: sem estatísticas para ${item.repo}`);
    erros.push(...validarAvancado(item, onde));
  }
  for (const item of catalogo.itens) {
    for (const d of item.deps || []) if (!ids.has(d)) erros.push(`item ${item.id}: depende de "${d}", que não existe`);
    if (item.req?.from && !ids.has(item.req.from)) erros.push(`item ${item.id}: req.from "${item.req.from}" não existe`);
  }
  const pacotes = new Set();
  for (const p of catalogo.pacotes) {
    if (pacotes.has(p.id)) erros.push(`pack ${p.id}: id repetido`);
    pacotes.add(p.id);
    if (!p.name || !p.goal || !Array.isArray(p.mods) || !p.mods.length) erros.push(`pack ${p.id}: incompleto`);
    for (const id of p.mods || []) if (!ids.has(id)) erros.push(`pack ${p.id}: item "${id}" não existe`);
    if (catalogo.temas && !catalogo.temas[p.tema]) erros.push(`pack ${p.id}: tema desconhecido "${p.tema}"`);
    if (p.rede !== undefined) erros.push(`pack ${p.id}: "rede" vale só para itens`);
    erros.push(...validarAvancado(p, `pack ${p.id}`));
  }
  return erros;
}

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const ler = (p) => JSON.parse(readFileSync(join(RAIZ, p), "utf8"));
  const erros = validarCatalogo({ catalogo: ler("data/catalogo.json"), estatisticas: ler("data/estatisticas.json") });
  if (erros.length) {
    console.error(`Catálogo com ${erros.length} problema(s):\n- ` + erros.join("\n- "));
    process.exit(1);
  }
  const c = ler("data/catalogo.json");
  console.log(`Catálogo ok: ${c.itens.length} projetos e ${c.pacotes.length} packs.`);
}
