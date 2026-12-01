#!/usr/bin/env node
// Checks that the catalog is consistent before building the site.
// Usage: node scripts/validar.mjs  (exits with an error if it finds a problem)
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ACCESS_TYPES, TARGETS, USES } from "../packages/core/src/filters.ts";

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

// Item or pack id: the same format the setup codes accept, and never with the start of a code
// (SA-, PAC- or PLUG-, in any case), otherwise the typed or pasted id becomes a setup code.
const ID = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const PREFIXO_DE_CODIGO = /^(sa|pac|plug)-/i;
export function validarId(id, onde) {
  if (typeof id !== "string" || !ID.test(id)) return [`${onde}: id "${id}" precisa ter só letras minúsculas, números, ponto, hífen ou sublinhado (até 64)`];
  if (PREFIXO_DE_CODIGO.test(id)) return [`${onde}: id "${id}" não pode começar com sa-, pac- ou plug- (é o começo de um código de setup)`];
  return [];
}

// Advanced use: an item or pack with "avancado": 1 shows the risk warning ("risco", and "rede" when it opens a port
// on the network) on the site, in the manager and in the terminal before installing. Both texts come in Portuguese and English.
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

// Preview: the same request without and with the item or pack ("antes" and "depois" images), an optional short muted clip,
// the alt text in both languages and the credit with the license. Only files from the site itself (apps/web/public/previas):
// third-party images get copied there, with a compatible license and credit, never through a direct link.
export const LICENCAS_PREVIA = ["proprio", "CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0", "MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause"];
export const MAX_IMAGEM_PREVIA = 400 * 1024;
export const MAX_CLIPE_PREVIA = 3 * 1024 * 1024;
const PUBLICO = join(dirname(fileURLToPath(import.meta.url)), "..", "apps", "web", "public");
const IMAGEM_PREVIA = /^\/previas\/[a-z0-9][a-z0-9._-]{0,63}\/[a-z0-9][a-z0-9._-]{0,63}\.(webp|avif|png|jpg|jpeg)$/;
const CLIPE_PREVIA = /^\/previas\/[a-z0-9][a-z0-9._-]{0,63}\/[a-z0-9][a-z0-9._-]{0,63}\.(mp4|webm)$/;
const alt = (x) => typeof x === "string" && x.trim().length >= 10 && x.length <= 300;

/** Size of the file in apps/web/public, or null if it does not exist. */
export function tamanhoPublico(src) {
  const f = join(PUBLICO, ...src.split("/").filter(Boolean));
  return existsSync(f) ? statSync(f).size : null;
}

export function validarPrevia(previa, onde, { tamanho = tamanhoPublico } = {}) {
  const erros = [];
  if (previa === undefined) return erros;
  if (!previa || typeof previa !== "object" || Array.isArray(previa)) return [`${onde}: "previa" precisa ser um objeto`];
  const conhecidos = ["antes", "depois", "tarefa", "tarefaEn", "clipe", "credito"];
  for (const k of Object.keys(previa)) if (!conhecidos.includes(k)) erros.push(`${onde}: "previa.${k}" não existe`);
  const arquivo = (campo, re, max, tipo) => {
    const a = previa[campo];
    if (!a || typeof a !== "object") return erros.push(`${onde}: falta "previa.${campo}"`);
    if (!re.test(String(a.src || ""))) return erros.push(`${onde}: "previa.${campo}.src" precisa ser ${tipo} em /previas/<id>/ (sem link para fora)`);
    if (!alt(a.alt) || !alt(a.altEn)) erros.push(`${onde}: "previa.${campo}" precisa de "alt" e "altEn" (10 a 300 letras)`);
    const t = tamanho(a.src);
    if (t === null) erros.push(`${onde}: o arquivo apps/web/public${a.src} não existe`);
    else if (t > max) erros.push(`${onde}: apps/web/public${a.src} passa de ${Math.round(max / 1024)} KB`);
  };
  arquivo("antes", IMAGEM_PREVIA, MAX_IMAGEM_PREVIA, "uma imagem webp, avif, png ou jpg");
  arquivo("depois", IMAGEM_PREVIA, MAX_IMAGEM_PREVIA, "uma imagem webp, avif, png ou jpg");
  if (previa.antes?.src && previa.antes.src === previa.depois?.src) erros.push(`${onde}: "previa.antes" e "previa.depois" são a mesma imagem`);
  if (!texto(previa.tarefa) || !texto(previa.tarefaEn)) erros.push(`${onde}: "previa.tarefa" e "previa.tarefaEn" dizem o pedido feito nas duas imagens (20 a 500 letras)`);
  if (previa.clipe !== undefined) {
    arquivo("clipe", CLIPE_PREVIA, MAX_CLIPE_PREVIA, "um vídeo mp4 ou webm");
    const seg = previa.clipe?.segundos;
    if (!(Number.isInteger(seg) && seg > 0 && seg <= 20)) erros.push(`${onde}: "previa.clipe.segundos" precisa ser de 1 a 20 (clipe curto e sem som)`);
  }
  const c = previa.credito;
  if (!c || typeof c !== "object") erros.push(`${onde}: falta "previa.credito" (autor e licença)`);
  else {
    if (typeof c.autor !== "string" || !c.autor.trim() || c.autor.length > 120) erros.push(`${onde}: "previa.credito.autor" é obrigatório`);
    if (!LICENCAS_PREVIA.includes(c.licenca)) erros.push(`${onde}: "previa.credito.licenca" precisa ser uma destas: ${LICENCAS_PREVIA.join(", ")}`);
    if (c.licenca !== "proprio" && !/^https:\/\/\S+$/.test(String(c.fonte || ""))) erros.push(`${onde}: imagem de terceiros precisa de "previa.credito.fonte" (link https de onde veio)`);
  }
  return erros;
}

// Creator videos: only YouTube or Instagram, always with title, creator, channel and the check date.
// The site and the manager show their own card and only load the official player after the click.
export const MAX_VIDEOS = 6;
export const URL_YOUTUBE = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/;
export const URL_INSTAGRAM = /^https:\/\/www\.instagram\.com\/(?:p|reel)\/([\w-]{5,40})\/$/;
const CANAL_YOUTUBE = /^https:\/\/www\.youtube\.com\/(?:@[\w.%-]{2,100}|channel\/UC[\w-]{22}|(?:c|user)\/[\w.%-]{1,100})$/;
const CANAL_INSTAGRAM = /^https:\/\/www\.instagram\.com\/[\w.]{1,30}\/$/;

export function validarVideos(videos, onde) {
  const erros = [];
  if (videos === undefined) return erros;
  if (!Array.isArray(videos) || !videos.length || videos.length > MAX_VIDEOS) return [`${onde}: "videos" precisa ser uma lista de 1 a ${MAX_VIDEOS} vídeos`];
  const vistos = new Set();
  videos.forEach((v, i) => {
    const aqui = `${onde}, vídeo ${i + 1}`;
    if (!v || typeof v !== "object") return erros.push(`${aqui}: precisa ser um objeto`);
    const conhecidos = ["url", "titulo", "criador", "canal", "idioma", "verificado"];
    for (const k of Object.keys(v)) if (!conhecidos.includes(k)) erros.push(`${aqui}: "${k}" não existe`);
    const yt = URL_YOUTUBE.test(String(v.url || ""));
    const ig = URL_INSTAGRAM.test(String(v.url || ""));
    if (!yt && !ig) erros.push(`${aqui}: "url" precisa ser https://www.youtube.com/watch?v=<id> ou https://www.instagram.com/p/<id>/`);
    if (vistos.has(v.url)) erros.push(`${aqui}: vídeo repetido`);
    vistos.add(v.url);
    for (const campo of ["titulo", "criador"]) if (typeof v[campo] !== "string" || !v[campo].trim() || v[campo].length > 200) erros.push(`${aqui}: falta "${campo}"`);
    if (yt && !CANAL_YOUTUBE.test(String(v.canal || ""))) erros.push(`${aqui}: "canal" precisa ser o link do canal no YouTube (https://www.youtube.com/@nome)`);
    if (ig && !CANAL_INSTAGRAM.test(String(v.canal || ""))) erros.push(`${aqui}: "canal" precisa ser o perfil no Instagram (https://www.instagram.com/nome/)`);
    if (v.idioma !== undefined && v.idioma !== "pt" && v.idioma !== "en") erros.push(`${aqui}: "idioma" é pt ou en`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v.verificado || ""))) erros.push(`${aqui}: falta "verificado" (a data em que o vídeo foi conferido, AAAA-MM-DD)`);
  });
  return erros;
}

// Filter fields, when the catalog knows more than can be deduced: extra uses and AIs, access (account, API
// key or paid program), whether it works offline and the free disk space it needs (GB, with the models).
export function validarFiltros(item, onde) {
  const erros = [];
  const doConjunto = (campo, valores) => {
    const v = item[campo];
    if (v === undefined) return;
    if (!Array.isArray(v) || !v.length || new Set(v).size !== v.length || !v.every((x) => valores.includes(x))) erros.push(`${onde}: "${campo}" precisa ser uma lista sem repetição com: ${valores.join(", ")}`);
  };
  doConjunto("usos", USES);
  doConjunto("alvos", TARGETS);
  if (item.acesso !== undefined && !ACCESS_TYPES.includes(item.acesso)) erros.push(`${onde}: "acesso" é um destes: ${ACCESS_TYPES.join(", ")}`);
  if (item.offline !== undefined && ![0, 1, true, false].includes(item.offline)) erros.push(`${onde}: "offline" é 1 (funciona sem internet) ou 0 (precisa de internet)`);
  if (item.disco !== undefined && !(typeof item.disco === "number" && item.disco > 0 && item.disco <= 2000)) erros.push(`${onde}: "disco" é o espaço livre que ele pede, em GB (de 0,1 a 2000)`);
  return erros;
}

export function validarCatalogo({ catalogo, estatisticas, tamanho = tamanhoPublico }) {
  const erros = [];
  const ids = new Set();
  // Each computer tool needs the explanation that shows in the app's "?" (in Portuguese and English)
  for (const n of Object.keys(catalogo.prerequisitos || {})) {
    if (!String(catalogo.prerequisitosInfo?.[n] || "").trim()) erros.push(`pré-requisito ${n}: falta a explicação em prerequisitosInfo`);
    if (catalogo.en?.prerequisitos && !String(catalogo.en?.prerequisitosInfo?.[n] || "").trim()) erros.push(`pré-requisito ${n}: falta a explicação em inglês em en.prerequisitosInfo`);
  }
  for (const item of catalogo.itens) {
    const onde = `item ${item.id || "(sem id)"}`;
    for (const campo of OBRIGATORIOS) if (item[campo] === undefined || item[campo] === "") erros.push(`${onde}: falta "${campo}"`);
    if (item.id !== undefined) erros.push(...validarId(item.id, onde));
    if (ids.has(item.id)) erros.push(`${onde}: id repetido`);
    ids.add(item.id);
    if (!/^[\w.-]+\/[\w.-]+$/.test(item.repo || "")) erros.push(`${onde}: repo inválido "${item.repo}"`);
    if (!catalogo.tipos[item.kind]) erros.push(`${onde}: tipo desconhecido "${item.kind}"`);
    for (const c of item.cats || []) if (!catalogo.categorias[c]) erros.push(`${onde}: categoria desconhecida "${c}"`);
    for (const e of item.env || []) if (!catalogo.ambientes[e]) erros.push(`${onde}: ambiente desconhecido "${e}"`);
    for (const n of item.need || []) if (!catalogo.prerequisitos[n]) erros.push(`${onde}: pré-requisito desconhecido "${n}"`);
    // "Mais detalhes" of My setup: powers (2 to 4 short sentences, in Portuguese and English) and a YouTube video
    const frases = (l) => Array.isArray(l) && l.length >= 2 && l.length <= 4 && l.every((x) => typeof x === "string" && x.trim() && x.length <= 120);
    if (item.poderes !== undefined && !frases(item.poderes)) erros.push(`${onde}: "poderes" precisa ter de 2 a 4 frases curtas`);
    if (item.en?.poderes !== undefined && !frases(item.en.poderes)) erros.push(`${onde}: "en.poderes" precisa ter de 2 a 4 frases curtas`);
    if (item.video !== undefined) erros.push(`${onde}: "video" virou "videos" (lista com url, titulo, criador, canal e verificado)`);
    erros.push(...validarVideos(item.videos, onde), ...validarPrevia(item.previa, onde, { tamanho }));
    const verifica = TIPOS_INSTALACAO[item.i?.t];
    if (!verifica) erros.push(`${onde}: instalação de tipo desconhecido "${item.i?.t}"`);
    else if (!verifica(item.i)) erros.push(`${onde}: instalação "${item.i.t}" incompleta`);
    if (estatisticas && !estatisticas.repos[item.repo]) erros.push(`${onde}: sem estatísticas para ${item.repo}`);
    erros.push(...validarAvancado(item, onde), ...validarFiltros(item, onde));
  }
  for (const item of catalogo.itens) {
    for (const d of item.deps || []) if (!ids.has(d)) erros.push(`item ${item.id}: depende de "${d}", que não existe`);
    if (item.req?.from && !ids.has(item.req.from)) erros.push(`item ${item.id}: req.from "${item.req.from}" não existe`);
  }
  const pacotes = new Set();
  for (const p of catalogo.pacotes) {
    erros.push(...validarId(p.id, `pack ${p.id}`));
    if (pacotes.has(p.id)) erros.push(`pack ${p.id}: id repetido`);
    pacotes.add(p.id);
    if (!p.name || !p.goal || !Array.isArray(p.mods) || !p.mods.length) erros.push(`pack ${p.id}: incompleto`);
    for (const id of p.mods || []) if (!ids.has(id)) erros.push(`pack ${p.id}: item "${id}" não existe`);
    if (catalogo.temas && !catalogo.temas[p.tema]) erros.push(`pack ${p.id}: tema desconhecido "${p.tema}"`);
    if (p.rede !== undefined) erros.push(`pack ${p.id}: "rede" vale só para itens`);
    erros.push(...validarVideos(p.videos, `pack ${p.id}`), ...validarPrevia(p.previa, `pack ${p.id}`, { tamanho }));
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
