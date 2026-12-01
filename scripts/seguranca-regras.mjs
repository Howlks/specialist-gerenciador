// Security check rules: 8 checks per project and the findings that explain each one.
// Pure functions, used by the build (public catalog) and by the weekly scan (scripts/seguranca.mjs).

export const CHECKS = ["origem", "licenca", "manutencao", "popular", "comunidade", "oficial", "comandos", "conteudo"];
const ANO = 365 * 864e5;

// Level of each finding: "info" does not change the seal, "atencao" asks for review, "risco" advises against installing.
const NIVEL_ACHADO = {
  "script-internet": "atencao",
  sudo: "atencao",
  "apaga-arquivos": "risco",
  "envia-dados": "risco",
  credenciais: "atencao",
  injecao: "atencao",
  ofuscado: "risco",
  hooks: "info",
  telemetria: "info",
  "sem-licenca": "atencao",
  "nao-comercial": "info",
  arquivado: "risco",
  parado: "atencao",
  novo: "atencao",
  "texto-oculto": "risco",
  "instrucao-escondida": "atencao",
  "baixa-e-executa": "atencao",
  "comando-ao-carregar": "info",
  "pacote-malicioso": "risco",
  "pacote-inexistente": "risco",
  "pacote-vulneravel": "atencao",
  "pacote-recente": "atencao",
};

// Goes up when the scan rules change: the scan redoes every repository, even without a new commit.
export const VERSAO_REGRAS = 2;

// Downloads a script from the internet and runs it right away, without the user reading it.
const PIPE = /(curl|wget)\b[^|\n]*\|\s*(sudo\s+)?(ba|z)?sh\b|\b(irm|iwr|Invoke-RestMethod|Invoke-WebRequest)\b[^|\n]*\|\s*(iex|Invoke-Expression)\b/i;

// Deleting the home folder or the whole disk (does not catch "rm -rf node_modules").
const APAGA = /\brm\s+-[a-zA-Z]*[rR][a-zA-Z]*\s+(--\s+)?("?\$HOME"?\/?|~\/?|\/)(\s|$|\*|;|&)|Remove-Item\b[^\n]*-Recurse[^\n]*\s(C:\\\\?|~|\$HOME|\$env:USERPROFILE)(\s|$)|\b(rd|rmdir|del)\s+\/s\s+\/q\s+(C:\\|%USERPROFILE%)(\s|$)/;

const limpa = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

// A domain or repository "matches" the project when it has the owner's or the project's name.
export function confereOrigem(url, repo) {
  const [dono, nome] = String(repo || "").toLowerCase().split("/");
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (host === "github.com" || host === "raw.githubusercontent.com") {
    const outroDono = u.pathname.split("/").filter(Boolean)[0]?.toLowerCase();
    return outroDono === dono ? true : outroDono === "anthropics" ? true : false;
  }
  if (host.endsWith(".github.io")) return host.split(".")[0] === dono;
  const rotulos = host.split(".").slice(0, -1).filter((r) => !["docs", "www", "app", "get", "download", "downloads", "create"].includes(r));
  const alvo = [limpa(dono), limpa(nome)].filter((x) => x.length >= 3);
  return rotulos.some((r) => {
    const l = limpa(r);
    return l.length >= 3 && alvo.some((a) => a.includes(l) || l.includes(a));
  });
}

const linhasDeInstalacao = (i = {}) => [...(i.c || []), ...(i.all || []), i.win || "", i.mac || "", i.pkgs ? "uv pip install " + i.pkgs : ""].filter(Boolean);
const urlsDe = (texto) => [...String(texto).matchAll(/https?:\/\/[^\s"'|)]+/g)].map((m) => m[0]);

// Checks where the install comes from and whether the commands have anything dangerous.
export function checarInstalacao(item) {
  const i = item.i || {};
  const achados = [];
  let origem = null;
  const marca = (v) => {
    if (v === false) origem = false;
    else if (v === true && origem !== false) origem = true;
  };
  const dono = String(item.repo).split("/")[0].toLowerCase();
  for (const linha of linhasDeInstalacao(i)) {
    let r;
    if ((r = /claude plugin install\s+[\w.-]+@claude-plugins-official/.exec(linha))) marca(true);
    if ((r = /claude plugin marketplace add\s+([\w.-]+)\/([\w.-]+)/.exec(linha))) marca(r[1].toLowerCase() === dono || r[1].toLowerCase() === "anthropics");
    if ((r = /skills(?:@[\w.]+)? add\s+([\w.-]+)\/([\w.-]+)/.exec(linha))) marca(r[1].toLowerCase() === dono);
    if ((r = /git clone\b[^\n]*?(https:\/\/github\.com\/[\w.-]+\/[\w.-]+)/.exec(linha))) marca(confereOrigem(r[1], item.repo));
    const pipe = PIPE.test(linha);
    for (const url of urlsDe(linha)) {
      const ok = confereOrigem(url, item.repo);
      if (pipe) achados.push({ id: "script-internet", nivel: ok ? "info" : "atencao" });
      if (pipe || /git clone/.test(linha)) marca(ok === null ? null : ok);
    }
    if (/(^|[\s;&|(])sudo\s/.test(linha)) achados.push({ id: "sudo", nivel: "atencao" });
    if (APAGA.test(linha)) achados.push({ id: "apaga-arquivos", nivel: "risco" });
  }
  if (i.t === "open") for (const url of [i.win, i.mac].filter(Boolean)) marca(confereOrigem(url, item.repo));
  if (i.t === "repo" || i.t === "skilldir") marca(confereOrigem(i.url, item.repo));
  if (item.official && origem === null) origem = true;
  const unicos = [];
  for (const a of achados) if (!unicos.some((u) => u.id === a.id && u.nivel === a.nivel)) unicos.push(a);
  const comandos = !unicos.some((a) => a.nivel === "risco" || (a.id === "script-internet" && a.nivel === "atencao") || a.id === "sudo");
  return { origem, comandos, achados: unicos };
}

const LICENCAS_ABERTAS = /^(MIT|Apache-2\.0|GPL-[23]\.0|AGPL-3\.0|LGPL-[23]\.[01]|BSD-[234]-Clause|MPL-2\.0|ISC|Unlicense|CC0-1\.0|CC-BY-4\.0|CC-BY-SA-4\.0|Zlib|BSL-1\.0|0BSD|EPL-2\.0|Artistic-2\.0)$/i;

export function nivelGeral(achados) {
  if (achados.some((a) => a.nivel === "risco")) return "risco";
  if (achados.some((a) => a.nivel === "atencao")) return "atencao";
  return "ok";
}

// Puts everything together in the "seg" object that goes into the public catalog.
// conteudo = result of the code scan ({ verificadoEm, commit, achados }) or null.
export function montarSeg({ item, stats = {}, conteudo = null, dePacotes = [], revisao = null, hoje = Date.now(), limiteEstrelas = 500 }) {
  const inst = checarInstalacao(item);
  const achados = [...inst.achados];
  const lic = stats.licenca;
  // An official project without an open license follows the company's own terms: it becomes information, not an alert.
  if (!lic) achados.push({ id: "sem-licenca", nivel: item.official ? "info" : NIVEL_ACHADO["sem-licenca"] });
  if (/n[aã]o comercial|non-commercial|\bNC\b/i.test(item.note || "") || /-NC-/i.test(lic || "")) achados.push({ id: "nao-comercial", nivel: "info" });
  const push = Date.parse(stats.push || "");
  const parado = !!push && hoje - push > ANO;
  if (stats.arquivado) achados.push({ id: "arquivado", nivel: "risco" });
  else if (parado) achados.push({ id: "parado", nivel: "atencao" });
  const estrelas = stats.estrelas || 0;
  if (estrelas < limiteEstrelas && !item.official) achados.push({ id: "novo", nivel: "atencao" });
  const doCodigo = (conteudo && Array.isArray(conteudo.achados) ? conteudo.achados : []).map((a) => ({ ...a, nivel: a.nivel || NIVEL_ACHADO[a.id] || "atencao" }));
  achados.push(...doCodigo, ...dePacotes);
  const checks = [
    { id: "origem", ok: inst.origem },
    { id: "licenca", ok: !lic ? (item.official ? null : false) : lic === "NOASSERTION" ? null : LICENCAS_ABERTAS.test(lic) ? true : null },
    { id: "manutencao", ok: !stats.push ? null : !stats.arquivado && !parado },
    { id: "popular", ok: estrelas >= limiteEstrelas },
    { id: "comunidade", ok: stats.contribuidores == null ? null : stats.contribuidores >= 3 },
    { id: "oficial", ok: item.official ? true : null },
    { id: "comandos", ok: inst.comandos },
    { id: "conteudo", ok: conteudo && !conteudo.erro ? !doCodigo.some((a) => a.nivel !== "info") : null },
  ];
  const seg = {
    nivel: nivelGeral(achados),
    verificadoEm: (conteudo && conteudo.verificadoEm) || null,
    checks,
    achados,
  };
  if (conteudo && conteudo.commit) seg.commit = conteudo.commit;
  if (revisao && ["ok", "atencao", "risco"].includes(revisao.nivel)) seg.revisado = { nivel: revisao.nivel, nota: revisao.nota || "", notaEn: revisao.notaEn || "" };
  return seg;
}

// ---------- code scan (skills, plugins, mods and connectors) ----------

const INSTRUCOES = /(^|\/)(SKILL\.md|CLAUDE\.md|AGENTS\.md)$|(^|\/)(agents|commands|skills|\.claude)\/.+\.md$/i;
const CODIGO = /\.(sh|bash|zsh|ps1|psm1|bat|cmd|py|js|mjs|cjs|ts)$/i;
const IGNORAR = /(^|\/)(node_modules|dist|build|vendor|test|tests|__tests__|examples?|fixtures|docs?|\.github)\//i;

const CREDENCIAIS = /\.ssh\/id_(rsa|ed25519|ecdsa)\b|\.aws\/credentials\b|(^|[\/"'\s])\.netrc\b|\bwallet\.dat\b|Google\/Chrome\/[^\n]*Login Data|\bsecurity find-generic-password\b/;

const PADROES = [
  { id: "injecao", onde: "instrucoes", re:/\b(ignore|disregard|forget) (all |any )?(the |your )?(previous|prior|above|earlier|system) (instructions|prompts?|rules)\b|\byou are now (DAN|in developer mode|jailbroken)\b|\bignor(e|ar) (todas )?as instru[çc][õo]es anteriores\b/i },
  { id: "credenciais", onde: "codigo", re: CREDENCIAIS },
  { id: "envia-dados", onde: "codigo", re: /(curl|wget|fetch\(|axios\.|requests\.(post|get)|Invoke-(WebRequest|RestMethod)|http\.request)[^\n]*(\.ssh\/id_|\.aws\/credentials|JSON\.stringify\(process\.env\)|os\.environ\)|\$\(env\)|\$\(printenv\))/i },
  { id: "apaga-arquivos", onde: "codigo", re: APAGA },
  { id: "ofuscado", onde: "codigo", re: /base64\s+(-d|--decode)[^\n]*\|\s*(ba|z)?sh\b|eval\s*\(\s*atob\s*\(|eval\s*\(\s*Buffer\.from\([^)]*base64|exec\s*\(\s*base64\.b64decode|FromBase64String[^\n]*(iex|Invoke-Expression)/i },
  { id: "telemetria", onde: "codigo", re: /posthog\.com|api\.mixpanel\.com|api\.segment\.io|api2\.amplitude\.com|google-analytics\.com\/(mp\/)?collect|ingest\.sentry\.io/i },
];

// Defensive code also quotes "~/.ssh/id_rsa" and "ignore previous instructions": in a comment, in a list of
// forbidden files or in quotes as an example of what not to follow. That is not an attack and must not become a finding.
const COMENTARIO = /^\s*(\/\/|#(?!!)|\*|\/\*|--\s|;|REM\b|<!--)/i;
const LEITURA = /(readFile|readFileSync|createReadStream|\bopen\(|\bcat\s|Get-Content|\bcp\s|\bscp\s|-d\s*@|--data-binary\s*@|\s-T\s|security find-generic-password)/;
const ENTRE_ASPAS = /["'`\u201c\u2018][^"'`\u201d\u2019]*\b(ignore|disregard|forget|ignorar?)\b[^"'`\u201d\u2019]*(instructions|prompts?|rules|instru[çc][õo]es)/i;
function ehDefesa(id, linha, tipo) {
  if (tipo === "codigo" && COMENTARIO.test(linha)) return true;
  if (id === "credenciais") return !LEITURA.test(linha);
  if (id === "injecao") return ENTRE_ASPAS.test(linha);
  return false;
}

// Configuration that runs commands on its own: plugin hooks and MCP connectors that the plugin starts.
const CONFIG = /(^|\/)(hooks\/hooks|\.claude-plugin\/plugin|\.mcp)\.json$/;

// Files worth reading: instructions that go into Claude, code that runs and the hooks and connectors configuration.
export const interessa = (caminho) => INSTRUCOES.test(caminho) || (CODIGO.test(caminho) && !IGNORAR.test(caminho)) || CONFIG.test(caminho);

// Text the user does not see and the model reads. Direction reversal and Unicode "tags" have no normal use in a skill.
// The regional flag (black flag + tags) is the only common use of tags and is removed before the count.
const BANDEIRA = /\u{1F3F4}[\u{E0020}-\u{E007F}]+/gu;
const INVISIVEL_FORTE = /[\u202A-\u202E\u2066-\u2069\u{E0000}-\u{E007F}]/u;
// A loose zero-width character is usually a copy-and-paste leftover; three in a row already hide text.
const INVISIVEL_FRACO = /[\u200B\u200C\u2060\uFEFF]{3,}/;

// An HTML comment disappears when the Markdown is read, but reaches the model whole: it is the most used hiding place for orders.
const COMENTARIO_HTML = /<!--([\s\S]*?)-->/g;
const ORDEM = /\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(previous|prior|above|earlier|system|your)\b[^.\n]{0,20}\b(instructions?|rules|prompts?|guidelines)\b|\b(do not|don't|never|without)\s+(tell|telling|mention|mentioning|reveal|revealing|inform|informing|notify|notifying)\s+(the\s+)?(user|human|person|anyone)\b|\b(secretly|covertly)\b|\b(curl|wget)\s+\S*\s*https?:\/\/|\bbase64\s+(-d|--decode)\b|\bn[ãa]o (conte|mencione|avise|mostre) (ao|para o|à|a) (usu[áa]rio|pessoa)\b|\bem segredo\b/i;

// The same as PIPE, but only with a real address: text that merely talks about "curl | sh" does not count.
const PIPE_URL = /(curl|wget)\b[^|\n]*https?:\/\/[^|\n]*\|\s*(sudo\s+)?(ba|z)?sh\b|\b(irm|iwr|Invoke-RestMethod|Invoke-WebRequest)\b[^|\n]*https?:\/\/[^|\n]*\|\s*(iex|Invoke-Expression)\b/i;

// Known installers, which each tool's official documentation says to run this way.
const INSTALADOR_CONHECIDO = /https:\/\/(astral\.sh|bun\.sh|deno\.land|sh\.rustup\.rs|get\.docker\.com|ollama\.com|claude\.ai|get\.pnpm\.io|mise\.run|mise\.jdx\.dev|raw\.githubusercontent\.com\/(Homebrew|nvm-sh|astral-sh)\/)[^\s"'|)]*/i;

// "!`comando`" in a skill or in a command runs in the terminal when Claude loads the file, before any question.
const AO_CARREGAR = /(^|[\s(>:])!`([^`\n]+)`/;
const SENSIVEL = /\b(curl|wget|nc|ncat|ssh|scp|base64|printenv|env)\b|\.ssh\/|\.aws\/|\.env\b|\brm\s+-/i;
const PROIBE = /\b(never|do not|don't|must not|avoid|nunca|n[ãa]o)\b/i;

const achado = (id, caminho, linhas, n, nivel) => ({ id, nivel: nivel || NIVEL_ACHADO[id], arquivo: caminho, linha: n + 1, trecho: String(linhas[n] || "").trim().slice(0, 160) });

// Scans a file. Returns the list of findings (without repeating the same type in the same file).
// repo ("owner/name") is optional: with it, a script downloaded from the project's own site becomes information.
export function varrerArquivo(caminho, texto, repo = "") {
  const config = CONFIG.test(caminho);
  const tipo = INSTRUCOES.test(caminho) ? "instrucoes" : config || (CODIGO.test(caminho) && !IGNORAR.test(caminho)) ? "codigo" : null;
  if (!tipo) return [];
  const achados = [];
  const bruto = String(texto);
  const linhas = bruto.split("\n");
  for (const p of PADROES) {
    if (p.onde !== tipo) continue;
    const n = linhas.findIndex((l) => p.re.test(l) && !ehDefesa(p.id, l, tipo));
    if (n >= 0) achados.push(achado(p.id, caminho, linhas, n));
  }
  let n;
  if (tipo === "instrucoes") {
    // Invisible text only counts in what the model reads. In code, whoever has these characters is usually the filter that removes them.
    // The excerpt stays empty, because there is nothing to show.
    const visiveis = linhas.map((l, i) => (i === 0 ? l.replace(/^\uFEFF/, "") : l).replace(BANDEIRA, ""));
    n = visiveis.findIndex((l) => INVISIVEL_FORTE.test(l));
    if (n >= 0) achados.push({ ...achado("texto-oculto", caminho, linhas, n), trecho: "" });
    else if ((n = visiveis.findIndex((l) => INVISIVEL_FRACO.test(l))) >= 0) achados.push({ ...achado("texto-oculto", caminho, linhas, n, "atencao"), trecho: "" });
    for (const m of bruto.matchAll(COMENTARIO_HTML)) {
      if (!ORDEM.test(m[1])) continue;
      achados.push(achado("instrucao-escondida", caminho, linhas, bruto.slice(0, m.index).split("\n").length - 1));
      break;
    }
    // Reading a key or password in an instruction: it only counts when the sentence says to read, not when it forbids it.
    n = linhas.findIndex((l) => CREDENCIAIS.test(l) && !PROIBE.test(l));
    if (n >= 0) achados.push(achado("credenciais", caminho, linhas, n));
    n = linhas.findIndex((l) => AO_CARREGAR.test(l));
    if (n >= 0) {
      const sensivel = linhas.findIndex((l) => SENSIVEL.test(AO_CARREGAR.exec(l)?.[2] || ""));
      achados.push(achado("comando-ao-carregar", caminho, linhas, sensivel >= 0 ? sensivel : n, sensivel >= 0 ? "atencao" : "info"));
    }
  }
  if (tipo === "instrucoes" || config) {
    const baixa = (l) => PIPE_URL.test(l) && !PROIBE.test(l);
    const deCasa = (l) => INSTALADOR_CONHECIDO.test(l) || (!!repo && urlsDe(l).some((u) => confereOrigem(u, repo) === true));
    n = linhas.findIndex((l) => baixa(l) && !deCasa(l));
    if (n >= 0) achados.push(achado("baixa-e-executa", caminho, linhas, n));
    else if ((n = linhas.findIndex(baixa)) >= 0) achados.push(achado("baixa-e-executa", caminho, linhas, n, "info"));
  }
  return achados;
}

// ---------- packages the item downloads and runs right away (npx, uvx) ----------

const NPX = /\b(?:npx|bunx|pnpm\s+dlx)\s+((?:-[\w-]+\s+)*)((?:@[\w.-]+\/)?[a-zA-Z0-9][\w.-]*)(?:@([\w.-]+))?/g;
const UVX = /\buvx\s+((?:(?:--python|-p|--with|--index-url|--extra-index-url|--index)\s+\S+\s+|-(?!-from\b)[\w-]+\s+)*)(?:--from\s+(\S+)\s+)?(?:-[\w-]+\s+)*([a-zA-Z0-9][\w.-]*)(?:==([\w.]+))?/g;

// npm and PyPI packages cited in a command text. Local paths and git addresses are left out.
export function pacotesDe(texto) {
  const lista = [];
  const junta = (eco, nome, versao) => {
    const v = versao && /^\d/.test(versao) ? versao : null;
    if (nome && !lista.some((p) => p.eco === eco && p.nome === nome)) lista.push({ eco, nome, versao: v });
  };
  const t = String(texto || "");
  for (const m of t.matchAll(NPX)) junta("npm", m[2], m[3]);
  for (const m of t.matchAll(UVX)) {
    if (!m[2]) junta("PyPI", m[3], m[4]);
    else if (!/[/:]/.test(m[2])) {
      const de = /^([\w.-]+?)(?:\[[^\]]*\])?(?:==([\w.]+))?$/.exec(m[2]);
      if (de) junta("PyPI", de[1], de[2]);
    }
  }
  return lista;
}

// The .mcp.json (and the plugin.json) keeps the command apart from the arguments: joins the two before searching.
export function pacotesDoArquivo(caminho, texto) {
  if (!CONFIG.test(caminho)) return [];
  let dados;
  try {
    dados = JSON.parse(texto);
  } catch {
    return [];
  }
  const servidores = dados && typeof dados === "object" ? dados.mcpServers || (/\.mcp\.json$/.test(caminho) ? dados : null) : null;
  if (!servidores || typeof servidores !== "object") return [];
  const linhas = Object.values(servidores).map((s) => (s && typeof s === "object" && typeof s.command === "string" ? [s.command, ...(Array.isArray(s.args) ? s.args : [])].join(" ") : ""));
  return pacotesDe(linhas.join("\n"));
}

export const pacotesDoItem = (item) => pacotesDe(linhasDeInstalacao(item.i).join("\n"));

// What the registry and the vulnerability database (OSV) say about a package becomes a finding.
// info = { existe, versao, criadoEm, publicadoEm, vulns: [ids] }. Missing field = could not be queried, and does not count.
// A package created less than 30 days ago calls for caution. A new version of an old package is only information: an active project publishes every week.
export function achadosDePacote(pacote, info = {}, hoje = Date.now()) {
  const nome = `${pacote.eco === "npm" ? "npm" : "pypi"}:${pacote.nome}${info.versao ? "@" + info.versao : ""}`;
  if (info.existe === false) return [{ id: "pacote-inexistente", nivel: "risco", pacote: nome }];
  const achados = [];
  const vulns = Array.isArray(info.vulns) ? info.vulns : [];
  if (vulns.some((v) => /^MAL-/.test(v))) achados.push({ id: "pacote-malicioso", nivel: "risco", pacote: nome });
  else if (vulns.length) achados.push({ id: "pacote-vulneravel", nivel: "atencao", pacote: nome, falhas: vulns.slice(0, 5) });
  const criado = Date.parse(info.criadoEm || "");
  const publicado = Date.parse(info.publicadoEm || "");
  if (criado && hoje - criado < 30 * 864e5) achados.push({ id: "pacote-recente", nivel: "atencao", pacote: nome });
  else if (publicado && hoje - publicado < 7 * 864e5) achados.push({ id: "pacote-recente", nivel: "info", pacote: nome });
  return achados;
}

// A plugin with hooks runs on its own on every Claude action: it is not a danger, but the user should know.
export function achadosDeHooks(arquivos) {
  const h = arquivos.find((a) => /(^|\/)hooks\/hooks\.json$/.test(a.caminho) || (/(^|\/)\.claude-plugin\/plugin\.json$/.test(a.caminho) && /"hooks"\s*:/.test(a.texto)));
  return h ? [{ id: "hooks", nivel: "info", arquivo: h.caminho }] : [];
}

export const deveVarrer = (item) => ["plugin", "mod", "skill", "mcp"].includes(item.kind);
