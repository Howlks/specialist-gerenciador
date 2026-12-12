// Site courses: checks data/courses.json and builds the public version.
// The public version goes to catalog/courses.json (the site publishes it at /courses.json) and carries only what anyone
// can see: titles, level, price, purchase link and the video of the preview lessons.
// Paid lesson videos and PDFs stay only in the student area (Supabase). If someone puts them in data/courses.json,
// the build drops them, field by field.

const STATUS = ["em-breve", "aberto"];
const text = (v) => (typeof v === "string" ? v.trim() : "");
const linkHttps = (v) => (/^https:\/\/\S+$/.test(text(v)) ? text(v) : "");

// Accepts the video id (11 characters) or a YouTube link and returns only the id. Anything else becomes "".
export function youTubeId(v) {
  const s = text(v);
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(
    /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtube-nocookie\.com\/embed\/|youtu\.be\/)([\w-]{11})(?:[?&#/]\S*)?$/,
  );
  return m ? m[1] : "";
}

// Only the English texts that exist; with none, the "en" field is not even sent.
function englishTexts(origin, fields) {
  const en = origin && origin.en && typeof origin.en === "object" ? origin.en : {};
  const out = {};
  for (const c of fields) if (text(en[c])) out[c] = text(en[c]);
  return Object.keys(out).length ? { en: out } : {};
}

/**
 * packIds: the ids of the catalog's packs. A course's optional `packs` lists the packs it teaches (site/pack-page.md R5):
 * each id must be a catalog pack, with no repeats.
 */
export function validateCourses(data, packIds = []) {
  const list = data && Array.isArray(data.cursos) ? data.cursos : null;
  if (!list) return ['data/courses.json: falta a lista "cursos"'];
  const errors = [];
  const ids = new Set();
  const known = new Set(packIds);
  list.forEach((c, i) => {
    const where = `curso ${(c && c.id) || "#" + (i + 1)}`;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test((c && c.id) || "")) errors.push(`${where}: id inválido (use letras minúsculas, números e hífen)`);
    if (ids.has(c && c.id)) errors.push(`${where}: id repetido`);
    ids.add(c && c.id);
    if (c && c.packs !== undefined) {
      if (!Array.isArray(c.packs)) errors.push(`${where}: "packs" precisa ser uma lista de ids de packs`);
      else {
        const seen = new Set();
        for (const p of c.packs) {
          if (typeof p !== "string" || !known.has(p)) errors.push(`${where}: o pack "${p}" não existe no catálogo`);
          else if (seen.has(p)) errors.push(`${where}: o pack "${p}" está repetido`);
          seen.add(p);
        }
      }
    }
    if (!STATUS.includes(c && c.status)) errors.push(`${where}: status precisa ser "em-breve" ou "aberto"`);
    if (!text(c && c.titulo)) errors.push(`${where}: falta o título`);
    if (text(c && c.checkout) && !linkHttps(c.checkout)) errors.push(`${where}: o link de compra precisa começar com https://`);
    const modules = c && Array.isArray(c.modulos) ? c.modulos : [];
    if (!modules.length) errors.push(`${where}: precisa de pelo menos um módulo`);
    modules.forEach((m, j) => {
      if (!text(m && m.titulo)) errors.push(`${where}, módulo ${j + 1}: falta o título`);
      const lessons = m && Array.isArray(m.aulas) ? m.aulas : [];
      if (!lessons.length) errors.push(`${where}, módulo ${j + 1}: precisa de pelo menos uma aula`);
      lessons.forEach((a, k) => {
        if (!text(a && a.titulo)) errors.push(`${where}, aula ${j + 1}.${k + 1}: falta o título`);
        if (a && a.previa && text(a.video) && !youTubeId(a.video)) errors.push(`${where}, aula ${j + 1}.${k + 1}: vídeo do YouTube inválido`);
      });
    });
  });
  return errors;
}

export function buildPublicCourses(data) {
  const list = data && Array.isArray(data.cursos) ? data.cursos : [];
  const cursos = list.map((c) => ({
    id: text(c.id),
    status: STATUS.includes(c.status) ? c.status : "em-breve",
    titulo: text(c.titulo),
    subtitulo: text(c.subtitulo),
    nivel: text(c.nivel),
    duracao: text(c.duracao),
    preco: text(c.preco),
    checkout: linkHttps(c.checkout),
    certificado: !!c.certificado,
    gratis: !!c.gratis,
    ...englishTexts(c, ["titulo", "subtitulo", "nivel", "duracao", "preco"]),
    // The packs the course teaches (site/pack-page.md R5), only when there are any.
    ...(Array.isArray(c.packs) && c.packs.length ? { packs: c.packs.filter((p) => typeof p === "string") } : {}),
    modulos: (Array.isArray(c.modulos) ? c.modulos : []).map((m) => ({
      titulo: text(m.titulo),
      ...englishTexts(m, ["titulo"]),
      aulas: (Array.isArray(m.aulas) ? m.aulas : []).map((a) => {
        const previa = !!a.previa;
        // Only the preview lesson can take the video to the site. The rest stays in the student area.
        const video = previa ? youTubeId(a.video) : "";
        return { titulo: text(a.titulo), ...englishTexts(a, ["titulo"]), duracao: text(a.duracao), previa, ...(video ? { video } : {}) };
      }),
    })),
  }));
  return { versao: 1, cursos };
}

// Reads the "role" of an old Supabase key (a JWT). The new keys start with sb_publishable_ or sb_secret_.
function keyRole(key) {
  const parts = key.split(".");
  if (parts.length !== 3) return "";
  try {
    const json = Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    return String(JSON.parse(json).role || "");
  } catch {
    return "";
  }
}

// The student area configuration goes to everyone's browser. It can only carry the project address
// and the public key (publishable, or the old anon). The secret key (service_role) stops the build right away.
export function checkCoursesConfig(cfg) {
  const c = cfg && typeof cfg === "object" ? cfg : {};
  const errors = [];
  const url = text(c.supabaseUrl).replace(/\/+$/, "");
  const key = text(c.supabaseAnonKey);
  if (/^sb_secret_/.test(key) || keyRole(key) === "service_role")
    errors.push("cursos.supabaseAnonKey: essa é a chave secreta (service_role). Ela dá acesso total ao banco e nunca pode ir para o site. Use a chave publishable (sb_publishable_...) ou a anon.");
  if (url && !/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url))
    errors.push('cursos.supabaseUrl: use o endereço do projeto, como "https://abcd.supabase.co", sem nada depois.');
  if (url && !key) errors.push("cursos.supabaseAnonKey: falta a chave publishable do projeto.");
  if (key && !url) errors.push("cursos.supabaseUrl: falta o endereço do projeto.");
  if (text(c.listaEspera) && !linkHttps(c.listaEspera)) errors.push("cursos.listaEspera: o link do formulário precisa começar com https://");
  if (text(c.bucket) && !/^[a-z0-9][a-z0-9_.-]*$/.test(text(c.bucket))) errors.push("cursos.bucket: use só letras minúsculas, números, ponto, hífen e sublinhado.");
  if (c.login !== undefined && (!Array.isArray(c.login) || !c.login.length || c.login.some((x) => x !== "google" && x !== "email")))
    errors.push('cursos.login: use ["google"], ["email"] ou ["google", "email"].');
  return errors;
}

/**
 * Selling needs a company: with no `responsavel.cnpj`, the project is kept by a private individual and everything it
 * receives is a donation (site/legal-pages.md R28). A course with a purchase link or Pro turned on (access in exchange
 * for a sponsorship) stops the build until the CNPJ is in the config.
 */
export function checkSalesConfig(config, cursos) {
  const cfg = config && typeof config === "object" ? config : {};
  const cnpj = typeof cfg.responsavel?.cnpj === "string" ? cfg.responsavel.cnpj.trim() : "";
  if (cnpj) return [];
  const list = cursos && Array.isArray(cursos.cursos) ? cursos.cursos : [];
  const errors = [];
  for (const c of list)
    if (c && typeof c.checkout === "string" && c.checkout.trim())
      errors.push(`course ${c.id || "?"}: a purchase link (checkout) needs responsavel.cnpj in data/config.json. Until there is a company, the project only takes donations.`);
  if (cfg.pro && cfg.pro.ligado === true)
    errors.push("pro.ligado: Pro gives access in exchange for a sponsorship, which is a sale, so it needs responsavel.cnpj in data/config.json. Until there is a company, keep it false.");
  return errors;
}
