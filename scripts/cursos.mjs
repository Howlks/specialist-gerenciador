// Site courses: checks data/cursos.json and builds the public version.
// The public version goes to catalog/cursos.json (the site publishes it at /cursos.json) and carries only what anyone
// can see: titles, level, price, purchase link and the video of the preview lessons.
// Paid lesson videos and PDFs stay only in the student area (Supabase). If someone puts them in data/cursos.json,
// the build drops them, field by field.

const STATUS = ["em-breve", "aberto"];
const texto = (v) => (typeof v === "string" ? v.trim() : "");
const linkHttps = (v) => (/^https:\/\/\S+$/.test(texto(v)) ? texto(v) : "");

// Accepts the video id (11 characters) or a YouTube link and returns only the id. Anything else becomes "".
export function idDoYouTube(v) {
  const s = texto(v);
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(
    /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtube-nocookie\.com\/embed\/|youtu\.be\/)([\w-]{11})(?:[?&#/]\S*)?$/,
  );
  return m ? m[1] : "";
}

// Only the English texts that exist; with none, the "en" field is not even sent.
function textosEn(origem, campos) {
  const en = origem && origem.en && typeof origem.en === "object" ? origem.en : {};
  const out = {};
  for (const c of campos) if (texto(en[c])) out[c] = texto(en[c]);
  return Object.keys(out).length ? { en: out } : {};
}

export function validarCursos(dados) {
  const lista = dados && Array.isArray(dados.cursos) ? dados.cursos : null;
  if (!lista) return ['data/cursos.json: falta a lista "cursos"'];
  const erros = [];
  const ids = new Set();
  lista.forEach((c, i) => {
    const onde = `curso ${(c && c.id) || "#" + (i + 1)}`;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test((c && c.id) || "")) erros.push(`${onde}: id inválido (use letras minúsculas, números e hífen)`);
    if (ids.has(c && c.id)) erros.push(`${onde}: id repetido`);
    ids.add(c && c.id);
    if (!STATUS.includes(c && c.status)) erros.push(`${onde}: status precisa ser "em-breve" ou "aberto"`);
    if (!texto(c && c.titulo)) erros.push(`${onde}: falta o título`);
    if (texto(c && c.checkout) && !linkHttps(c.checkout)) erros.push(`${onde}: o link de compra precisa começar com https://`);
    const modulos = c && Array.isArray(c.modulos) ? c.modulos : [];
    if (!modulos.length) erros.push(`${onde}: precisa de pelo menos um módulo`);
    modulos.forEach((m, j) => {
      if (!texto(m && m.titulo)) erros.push(`${onde}, módulo ${j + 1}: falta o título`);
      const aulas = m && Array.isArray(m.aulas) ? m.aulas : [];
      if (!aulas.length) erros.push(`${onde}, módulo ${j + 1}: precisa de pelo menos uma aula`);
      aulas.forEach((a, k) => {
        if (!texto(a && a.titulo)) erros.push(`${onde}, aula ${j + 1}.${k + 1}: falta o título`);
        if (a && a.previa && texto(a.video) && !idDoYouTube(a.video)) erros.push(`${onde}, aula ${j + 1}.${k + 1}: vídeo do YouTube inválido`);
      });
    });
  });
  return erros;
}

export function montarCursosPublicos(dados) {
  const lista = dados && Array.isArray(dados.cursos) ? dados.cursos : [];
  const cursos = lista.map((c) => ({
    id: texto(c.id),
    status: STATUS.includes(c.status) ? c.status : "em-breve",
    titulo: texto(c.titulo),
    subtitulo: texto(c.subtitulo),
    nivel: texto(c.nivel),
    duracao: texto(c.duracao),
    preco: texto(c.preco),
    checkout: linkHttps(c.checkout),
    certificado: !!c.certificado,
    gratis: !!c.gratis,
    ...textosEn(c, ["titulo", "subtitulo", "nivel", "duracao", "preco"]),
    modulos: (Array.isArray(c.modulos) ? c.modulos : []).map((m) => ({
      titulo: texto(m.titulo),
      ...textosEn(m, ["titulo"]),
      aulas: (Array.isArray(m.aulas) ? m.aulas : []).map((a) => {
        const previa = !!a.previa;
        // Only the preview lesson can take the video to the site. The rest stays in the student area.
        const video = previa ? idDoYouTube(a.video) : "";
        return { titulo: texto(a.titulo), ...textosEn(a, ["titulo"]), duracao: texto(a.duracao), previa, ...(video ? { video } : {}) };
      }),
    })),
  }));
  return { versao: 1, cursos };
}

// Reads the "role" of an old Supabase key (a JWT). The new keys start with sb_publishable_ or sb_secret_.
function papelDaChave(chave) {
  const partes = chave.split(".");
  if (partes.length !== 3) return "";
  try {
    const json = Buffer.from(partes[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    return String(JSON.parse(json).role || "");
  } catch {
    return "";
  }
}

// The student area configuration goes to everyone's browser. It can only carry the project address
// and the public key (publishable, or the old anon). The secret key (service_role) stops the build right away.
export function checarConfigCursos(cfg) {
  const c = cfg && typeof cfg === "object" ? cfg : {};
  const erros = [];
  const url = texto(c.supabaseUrl).replace(/\/+$/, "");
  const chave = texto(c.supabaseAnonKey);
  if (/^sb_secret_/.test(chave) || papelDaChave(chave) === "service_role")
    erros.push("cursos.supabaseAnonKey: essa é a chave secreta (service_role). Ela dá acesso total ao banco e nunca pode ir para o site. Use a chave publishable (sb_publishable_...) ou a anon.");
  if (url && !/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url))
    erros.push('cursos.supabaseUrl: use o endereço do projeto, como "https://abcd.supabase.co", sem nada depois.');
  if (url && !chave) erros.push("cursos.supabaseAnonKey: falta a chave publishable do projeto.");
  if (chave && !url) erros.push("cursos.supabaseUrl: falta o endereço do projeto.");
  if (texto(c.listaEspera) && !linkHttps(c.listaEspera)) erros.push("cursos.listaEspera: o link do formulário precisa começar com https://");
  if (texto(c.bucket) && !/^[a-z0-9][a-z0-9_.-]*$/.test(texto(c.bucket))) erros.push("cursos.bucket: use só letras minúsculas, números, ponto, hífen e sublinhado.");
  if (c.login !== undefined && (!Array.isArray(c.login) || !c.login.length || c.login.some((x) => x !== "google" && x !== "email")))
    erros.push('cursos.login: use ["google"], ["email"] ou ["google", "email"].');
  return erros;
}
