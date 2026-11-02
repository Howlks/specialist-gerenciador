// Cursos do site: confere o data/cursos.json e monta a versão pública.
// A versão pública vai para catalog/cursos.json (o site publica em /cursos.json) e leva só o que qualquer
// pessoa pode ver: títulos, nível, preço, link de compra e o vídeo das aulas de prévia.
// Vídeo de aula paga e PDF ficam só na área do aluno (Supabase). Se alguém puser isso no data/cursos.json,
// o build descarta, campo por campo.

const STATUS = ["em-breve", "aberto"];
const texto = (v) => (typeof v === "string" ? v.trim() : "");
const linkHttps = (v) => (/^https:\/\/\S+$/.test(texto(v)) ? texto(v) : "");

// Aceita o id do vídeo (11 caracteres) ou um link do YouTube e devolve só o id. Qualquer outra coisa vira "".
export function idDoYouTube(v) {
  const s = texto(v);
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(
    /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtube-nocookie\.com\/embed\/|youtu\.be\/)([\w-]{11})(?:[?&#/]\S*)?$/,
  );
  return m ? m[1] : "";
}

// Só os textos em inglês que existem; sem nenhum, o campo "en" nem vai.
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
        // Só a aula de prévia pode levar o vídeo para o site. O resto fica na área do aluno.
        const video = previa ? idDoYouTube(a.video) : "";
        return { titulo: texto(a.titulo), ...textosEn(a, ["titulo"]), duracao: texto(a.duracao), previa, ...(video ? { video } : {}) };
      }),
    })),
  }));
  return { versao: 1, cursos };
}

// Lê o "role" de uma chave antiga do Supabase (um JWT). As chaves novas começam com sb_publishable_ ou sb_secret_.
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

// A configuração da área do aluno vai para o navegador de todo mundo. Só pode levar o endereço do projeto
// e a chave pública (publishable, ou a anon antiga). A chave secreta (service_role) para o build na hora.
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
