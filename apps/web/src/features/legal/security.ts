import { SECURITY_IDS } from '@/lib/i18n/security-ids'
import { hasKey } from '@/lib/i18n/texts'
import { contactPhrase, esc, language, text, type LegalContext, type GeneratedPage } from './common'

// Security page: curation, the automatic check with the 8 checks, what happens with a risk,
// how the app protects the user and how to report a problem. The checks and the warnings use the same
// texts as the site (lib/i18n/texts), so the page and the seals never contradict each other.
export function securityPage(ctx: LegalContext): GeneratedPage {
  const { cfg } = ctx;
  const lang = language(ctx);
  const n = esc(cfg.brand.name);
  const checks = SECURITY_IDS.checks.map((id) => `<li><b>${esc(text("security.c." + id, lang))}.</b> ${esc(text("security.cd." + id, lang))}</li>`).join("\n");
  // Each warning with its general text and, under it, the per-level texts the drawer shows first (security.f.<id>.<level>).
  const levels = (id: string) =>
    (["risk", "warning", "info"] as const)
      .filter((nv) => hasKey(`security.f.${id}.${nv}`))
      .map((nv) => `<li><b>${esc(text("security.nv." + nv, lang))}:</b> ${esc(text(`security.f.${id}.${nv}`, lang))}</li>`);
  const notices = SECURITY_IDS.findings
    .map((id) => {
      const sub = levels(id);
      return `<li>${esc(text("security.f." + id, lang))}${sub.length ? `\n<ul>\n${sub.join("\n")}\n</ul>\n` : ""}</li>`;
    })
    .join("\n");
  const seal = (k: string) => esc(text("security.b." + k, lang));
  const repo = String(cfg.community?.repository || "").trim();
  const code = /^https:\/\/\S+$/.test(repo) ? ` <a href="${esc(repo)}">${esc(repo.replace(/^https:\/\//, ""))}</a>` : "";
  if (lang === "en") {
    const body = `
<p>${n} brings together projects made by other people. This page explains, with no fine print, what we do so you can install with peace of mind, what the automatic check looks at and what it can't guarantee.</p>
<h2>1. Curation</h2>
<ul>
<li>A project joins the catalog with <b>500 stars or more</b> on GitHub. Claude Code mods, which are recent, may join earlier, always with the new-project warning.</li>
<li>Before a project joins, a person reads its README and checks how to install it on Windows and Mac.</li>
<li>Everything is downloaded straight from the original repository or from the maker's website. ${n} doesn't host or modify anyone's code.</li>
<li>Donations and affiliate links never change the catalog order or the result of the check.</li>
</ul>
<h2>2. Automatic check, with changes looked for every day</h2>
<p>Every project goes through 8 checks, and the result shows on its page with the date and the version that was checked. Every day, a bot looks for changes and runs the checks again on the projects that changed:</p>
<ul>
${checks}
</ul>
<p>The result becomes a badge, shown on the card and on the page of each project:</p>
<ul>
<li><b>${seal("ok")}</b>: the check found no problems.</li>
<li><b>${seal("warning")}</b>: it found things worth your attention, such as a new or idle project, or a file that reads passwords. It doesn't mean the project is dangerous, only that the details are worth reading.</li>
<li><b>${seal("risk")}</b>: it found something that can cause harm, such as sending data to the internet, deleting folders or hiding code.</li>
</ul>
<p>Some notes are just for your information, such as a project that runs automatically on every Claude Code action. They show up as "good to know" and never change the badge.</p>
<p>Bots make mistakes too. When our curators review a warning, the project page shows their note, and the badge changes if the warning was wrong.</p>
<h3>What each warning means</h3>
<ul>
${notices}
</ul>
<h2>3. When the check finds a risk</h2>
<ul>
<li>The project gets the <b>${seal("risk")}</b> badge and is removed from the ready-made packs.</li>
<li>People who already have it installed get a warning in the app.</li>
<li>Our curators review the case. If the risk is confirmed, the project leaves the catalog. It only stays listed, with the warning, while the app still needs it to warn people who have it.</li>
</ul>
<h2>4. How the app and the installer protect you</h2>
<ul>
<li>The website and the scripts show every command before running it.</li>
<li>The app shows the plan and only installs after you confirm.</li>
<li>The local agent only listens on 127.0.0.1 and only accepts its own window, with a secret code created at install time. The website never talks to your computer.</li>
<li>The install command and the agent's updates download from the GitHub Releases and check the sha256 published on the website. Nothing needs administrator rights.</li>
<li>The app and the installer have no telemetry: they don't measure your usage or send reports.</li>
<li>The code of the website, the installer and the app is open source under the MIT license.${code}</li>
</ul>
<h2>5. What the check can't guarantee</h2>
<p>Stars and an automatic check are not a security audit. A project can change after the last check, and a bot doesn't understand everything. Before installing, review the commands and the project page, and install only what you'll use.</p>
<h2>6. Found a security problem?</h2>
<p>Write to us ${contactPhrase(cfg, lang, "at")} and tell us what you found, in which project or part of ${n}, and how to reproduce it. We reply within 72 hours.</p>
<ul>
<li>Please don't make the problem public before it's fixed.</li>
<li>If the problem is in the code of a catalog project, please also tell its authors on GitHub.</li>
</ul>
<p class="muted">Security contact in the standard format: <a href="/.well-known/security.txt">/.well-known/security.txt</a>.</p>
<p class="muted">This is a translation of the Portuguese page. If there is any difference between them, the Portuguese version prevails.</p>`;
    return { title: "Security", description: `How ${cfg.brand.name} checks catalog projects and protects the people who install them.`, body };
  }
  const body = `
<p>O ${n} junta projetos feitos por outras pessoas. Esta página explica, sem letra miúda, o que fazemos para você instalar com tranquilidade, o que a checagem automática olha e o que ela não consegue garantir.</p>
<h2>1. Curadoria</h2>
<ul>
<li>Entra no catálogo o projeto com <b>500 estrelas ou mais</b> no GitHub. Mods do Claude Code, que são recentes, podem entrar antes, sempre com o aviso de projeto novo.</li>
<li>Antes de um projeto entrar, uma pessoa lê o README e confere o jeito de instalar no Windows e no Mac.</li>
<li>Tudo é baixado direto do repositório original ou do site de quem fez o projeto. O ${n} não hospeda nem modifica o código de ninguém.</li>
<li>Doações e links de afiliado nunca mudam a ordem da vitrine nem o resultado da checagem.</li>
</ul>
<h2>2. Checagem automática, com busca de mudanças todo dia</h2>
<p>Cada projeto passa por 8 verificações, e o resultado aparece na página dele com a data e a versão conferida. Todo dia, um robô procura mudanças e refaz as verificações nos projetos que mudaram:</p>
<ul>
${checks}
</ul>
<p>O resultado vira um selo, que aparece no cartão e na página de cada projeto:</p>
<ul>
<li><b>${seal("ok")}</b>: a checagem não achou problemas.</li>
<li><b>${seal("warning")}</b>: achou pontos que merecem a sua atenção, como um projeto novo ou parado, ou um arquivo que lê senhas. Não quer dizer que o projeto é perigoso, só que vale ler os detalhes.</li>
<li><b>${seal("risk")}</b>: achou algo que pode causar dano, como enviar dados para a internet, apagar pastas ou esconder código.</li>
</ul>
<p>Alguns avisos são só para você saber, como um projeto que roda sozinho a cada ação do Claude Code. Eles aparecem como "bom saber" e nunca mudam o selo.</p>
<p>Robôs também erram. Quando a curadoria confere um aviso, a página do projeto mostra a nota dela, e o selo muda se o aviso foi engano.</p>
<h3>O que cada aviso quer dizer</h3>
<ul>
${notices}
</ul>
<h2>3. Quando a checagem acha um risco</h2>
<ul>
<li>O projeto ganha o selo <b>${seal("risk")}</b> e sai dos packs prontos.</li>
<li>Quem já tem o projeto instalado recebe um aviso no app.</li>
<li>A curadoria revisa o caso. Se o risco se confirmar, o projeto sai do catálogo. Ele só continua listado, com o aviso, enquanto o app precisar dele para avisar quem já tem.</li>
</ul>
<h2>4. Como o app e o instalador protegem você</h2>
<ul>
<li>O site e os scripts mostram cada comando antes de rodar.</li>
<li>O app mostra o plano e só instala depois que você confirma.</li>
<li>O agente local só escuta em 127.0.0.1 e só aceita a própria janela, com um código secreto criado na instalação. O site não conversa com o seu computador.</li>
<li>O comando de instalação e as atualizações do agente baixam das Releases do GitHub e conferem o sha256 publicado no site. Nada pede administrador.</li>
<li>O app e o instalador não têm telemetria: não medem o seu uso nem enviam relatórios.</li>
<li>O código do site, do instalador e do app é aberto, com licença MIT.${code}</li>
</ul>
<h2>5. O que a checagem não garante</h2>
<p>Estrelas e checagem automática não são auditoria de segurança. Um projeto pode mudar depois da última checagem, e um robô não entende tudo. Antes de instalar, confira os comandos e a página do projeto, e instale só o que você vai usar.</p>
<h2>6. Encontrou um problema de segurança?</h2>
<p>Escreva ${contactPhrase(cfg, lang, "para")} contando o que encontrou, em qual projeto ou parte do ${n}, e como reproduzir. Respondemos em até 72 horas.</p>
<ul>
<li>Pedimos que não divulgue o problema antes da correção.</li>
<li>Se o problema estiver no código de um projeto do catálogo, avise também os autores dele no GitHub.</li>
</ul>
<p class="muted">Contato de segurança no formato padrão: <a href="/.well-known/security.txt">/.well-known/security.txt</a>.</p>`;
  return { title: "Segurança", description: `Como o ${cfg.brand.name} checa os projetos do catálogo e protege quem instala.`, body };
}