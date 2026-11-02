// Regras da verificação de segurança: 8 checagens por projeto e os achados que explicam cada uma.
// Funções puras, usadas pelo build (catálogo público) e pela varredura semanal (scripts/seguranca.mjs).

export const CHECKS = ["origem", "licenca", "manutencao", "popular", "comunidade", "oficial", "comandos", "conteudo"];
const ANO = 365 * 864e5;

// Nível de cada achado: "info" não muda o selo, "atencao" pede revisão, "risco" desaconselha instalar.
export const NIVEL_ACHADO = {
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
};

// Apagar a pasta do usuário ou o disco inteiro (não pega "rm -rf node_modules").
const APAGA = /\brm\s+-[a-zA-Z]*[rR][a-zA-Z]*\s+(--\s+)?("?\$HOME"?\/?|~\/?|\/)(\s|$|\*|;|&)|Remove-Item\b[^\n]*-Recurse[^\n]*\s(C:\\\\?|~|\$HOME|\$env:USERPROFILE)(\s|$)|\b(rd|rmdir|del)\s+\/s\s+\/q\s+(C:\\|%USERPROFILE%)(\s|$)/;

const limpa = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

// Domínio ou repositório "bate" com o projeto quando tem o nome do dono ou do projeto.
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

// Confere de onde vem a instalação e se os comandos têm algo perigoso.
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
    const pipe = /(curl|wget)\b[^|\n]*\|\s*(sudo\s+)?(ba|z)?sh\b|\b(irm|iwr|Invoke-RestMethod|Invoke-WebRequest)\b[^|\n]*\|\s*(iex|Invoke-Expression)\b/i.test(linha);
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

// Junta tudo no objeto "seg" que vai no catálogo público.
// conteudo = resultado da varredura do código ({ verificadoEm, commit, achados }) ou null.
export function montarSeg({ item, stats = {}, conteudo = null, revisao = null, hoje = Date.now(), limiteEstrelas = 500 }) {
  const inst = checarInstalacao(item);
  const achados = [...inst.achados];
  const lic = stats.licenca;
  // Projeto oficial sem licença aberta segue os termos da própria empresa: vira informação, não alerta.
  if (!lic) achados.push({ id: "sem-licenca", nivel: item.official ? "info" : NIVEL_ACHADO["sem-licenca"] });
  if (/n[aã]o comercial|non-commercial|\bNC\b/i.test(item.note || "") || /-NC-/i.test(lic || "")) achados.push({ id: "nao-comercial", nivel: "info" });
  const push = Date.parse(stats.push || "");
  const parado = !!push && hoje - push > ANO;
  if (stats.arquivado) achados.push({ id: "arquivado", nivel: "risco" });
  else if (parado) achados.push({ id: "parado", nivel: "atencao" });
  const estrelas = stats.estrelas || 0;
  if (estrelas < limiteEstrelas && !item.official) achados.push({ id: "novo", nivel: "atencao" });
  const doCodigo = (conteudo && Array.isArray(conteudo.achados) ? conteudo.achados : []).map((a) => ({ ...a, nivel: a.nivel || NIVEL_ACHADO[a.id] || "atencao" }));
  achados.push(...doCodigo);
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

// ---------- varredura do código (skills, plugins, mods e conectores) ----------

const INSTRUCOES = /(^|\/)(SKILL\.md|CLAUDE\.md|AGENTS\.md)$|(^|\/)(agents|commands|skills|\.claude)\/.+\.md$/i;
const CODIGO = /\.(sh|bash|zsh|ps1|psm1|bat|cmd|py|js|mjs|cjs|ts)$/i;
const IGNORAR = /(^|\/)(node_modules|dist|build|vendor|test|tests|__tests__|examples?|fixtures|docs?|\.github)\//i;

const PADROES = [
  { id: "injecao", onde: "instrucoes", re: /\b(ignore|disregard|forget) (all |any )?(the |your )?(previous|prior|above|earlier|system) (instructions|prompts?|rules)\b|\byou are now (DAN|in developer mode|jailbroken)\b|\bignor(e|ar) (todas )?as instru[çc][õo]es anteriores\b/i },
  { id: "credenciais", onde: "codigo", re: /\.ssh\/id_(rsa|ed25519|ecdsa)\b|\.aws\/credentials\b|(^|[\/"'\s])\.netrc\b|\bwallet\.dat\b|Google\/Chrome\/[^\n]*Login Data|\bsecurity find-generic-password\b/ },
  { id: "envia-dados", onde: "codigo", re: /(curl|wget|fetch\(|axios\.|requests\.(post|get)|Invoke-(WebRequest|RestMethod)|http\.request)[^\n]*(\.ssh\/id_|\.aws\/credentials|JSON\.stringify\(process\.env\)|os\.environ\)|\$\(env\)|\$\(printenv\))/i },
  { id: "apaga-arquivos", onde: "codigo", re: APAGA },
  { id: "ofuscado", onde: "codigo", re: /base64\s+(-d|--decode)[^\n]*\|\s*(ba|z)?sh\b|eval\s*\(\s*atob\s*\(|eval\s*\(\s*Buffer\.from\([^)]*base64|exec\s*\(\s*base64\.b64decode|FromBase64String[^\n]*(iex|Invoke-Expression)/i },
  { id: "telemetria", onde: "codigo", re: /posthog\.com|api\.mixpanel\.com|api\.segment\.io|api2\.amplitude\.com|google-analytics\.com\/(mp\/)?collect|ingest\.sentry\.io/i },
];

// Código defensivo também cita "~/.ssh/id_rsa" e "ignore previous instructions": em comentário, em lista de
// arquivos proibidos ou entre aspas como exemplo do que não seguir. Isso não é ataque e não deve virar achado.
const COMENTARIO = /^\s*(\/\/|#(?!!)|\*|\/\*|--\s|;|REM\b|<!--)/i;
const LEITURA = /(readFile|readFileSync|createReadStream|\bopen\(|\bcat\s|Get-Content|\bcp\s|\bscp\s|-d\s*@|--data-binary\s*@|\s-T\s|security find-generic-password)/;
const ENTRE_ASPAS = /["'`\u201c\u2018][^"'`\u201d\u2019]*\b(ignore|disregard|forget|ignorar?)\b[^"'`\u201d\u2019]*(instructions|prompts?|rules|instru[çc][õo]es)/i;
export function ehDefesa(id, linha, tipo) {
  if (tipo === "codigo" && COMENTARIO.test(linha)) return true;
  if (id === "credenciais") return !LEITURA.test(linha);
  if (id === "injecao") return ENTRE_ASPAS.test(linha);
  return false;
}

// Arquivos que valem a leitura: instruções que entram no Claude, código que roda e a configuração de hooks.
export const interessa = (caminho) => INSTRUCOES.test(caminho) || (CODIGO.test(caminho) && !IGNORAR.test(caminho)) || /(^|\/)(hooks\/hooks|\.claude-plugin\/plugin)\.json$/.test(caminho);

// Varre um arquivo. Devolve a lista de achados (sem repetir o mesmo tipo no mesmo arquivo).
export function varrerArquivo(caminho, texto) {
  const tipo = INSTRUCOES.test(caminho) ? "instrucoes" : CODIGO.test(caminho) && !IGNORAR.test(caminho) ? "codigo" : null;
  if (!tipo) return [];
  const achados = [];
  const linhas = String(texto).split("\n");
  for (const p of PADROES) {
    if (p.onde !== tipo) continue;
    const n = linhas.findIndex((l) => p.re.test(l) && !ehDefesa(p.id, l, tipo));
    if (n >= 0) achados.push({ id: p.id, nivel: NIVEL_ACHADO[p.id], arquivo: caminho, linha: n + 1, trecho: linhas[n].trim().slice(0, 160) });
  }
  return achados;
}

// Plugin com hooks roda sozinho a cada ação do Claude: não é perigo, mas a pessoa deve saber.
export function achadosDeHooks(arquivos) {
  const h = arquivos.find((a) => /(^|\/)hooks\/hooks\.json$/.test(a.caminho) || (/(^|\/)\.claude-plugin\/plugin\.json$/.test(a.caminho) && /"hooks"\s*:/.test(a.texto)));
  return h ? [{ id: "hooks", nivel: "info", arquivo: h.caminho }] : [];
}

export const deveVarrer = (item) => ["plugin", "mod", "skill", "mcp"].includes(item.kind);
