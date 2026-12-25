// Items about Specialist Agent on the computer (the local agent and the manager): the same facts in the terms and in the privacy policy.
// host is the site's host (brand.url). The agent takes catalog.json from that site, but app.json from the fixed FEED_URL
// (apps/manager/src/agent/update.ts): if the domain moves, FEED_URL and SITE_ORIGIN must move in the same change.
// The section numbers are {{ref:<id>}} placeholders that renumber() fills in.
import { aiSentence } from '@specialist-agent/core/ais'

export const appTerms = {
  pt: (n: string, host: string) => `
<ul>
<li>O ${n} roda no seu computador: um agente local, instalado na sua pasta de usuário sem administrador, e o gerenciador, que abre no navegador. Ele instala, atualiza, liga e desliga projetos de terceiros, e sempre mostra o plano e pede a sua confirmação antes de mudar alguma coisa.</li>
<li>Para mostrar o que está instalado e as estatísticas de uso, ele lê as configurações das IAs que gerencia (${aiSentence('pt')}), em pastas como <code>~/.claude</code> (<code>~/.claude.json</code>), <code>~/.cursor</code>, <code>~/.codex</code> e <code>~/.gemini</code>, as pastas de skills delas, como <code>~/.agents/skills</code>, e o histórico local das sessões do Claude Code (<code>~/.claude/projects</code>). Essa leitura acontece só no seu computador, e nada disso é enviado para lugar nenhum.</li>
<li>Para procurar atualizações, ele fala com o GitHub (pelo git) e com ${host} (os arquivos catalog.json, app.json, community.json e tips.json), sem mandar nenhum identificador seu.</li>
<li>Enquanto a janela do gerenciador está aberta, o agente pergunta à API pública do GitHub os dois números públicos do repositório do projeto (estrelas e forks), sem cookie e sem token.</li>
<li>O agente só escuta no endereço local 127.0.0.1 e só aceita a janela do próprio gerenciador, com um código secreto criado na instalação e guardado só para o seu usuário. O site não conversa com o seu computador: os links dele só abrem o gerenciador.</li>
<li>Para se atualizar, o agente baixa a versão nova das Releases do GitHub e confere a impressão digital (sha256) publicada no site e a assinatura da versão antes de usar. Sem assinatura, ele não instala.</li>
<li>O Specialist Agent não tem telemetria nem anúncios. Links de afiliado aparecem sinalizados, como no site.</li>
<li>As regras de responsabilidade do item {{ref:responsabilidade}} também valem para o que você instala pelo Specialist Agent.</li>
</ul>`,
  en: (n: string, host: string) => `
<ul>
<li>${n} runs on your computer: a local agent, installed in your user folder without administrator rights, and the manager, which opens in your browser. It installs, updates, enables and disables third-party projects, and it always shows you the plan and asks for your confirmation before changing anything.</li>
<li>To show what is installed and your usage statistics, it reads the settings of the AIs it manages (${aiSentence('en')}), in folders such as <code>~/.claude</code> (<code>~/.claude.json</code>), <code>~/.cursor</code>, <code>~/.codex</code> and <code>~/.gemini</code>, their skill folders, such as <code>~/.agents/skills</code>, and your local Claude Code session history (<code>~/.claude/projects</code>). This happens only on your computer, and none of it is sent anywhere.</li>
<li>To check for updates, it contacts GitHub (through git) and ${host} (the catalog.json, app.json, community.json and tips.json files), without sending any identifier of yours.</li>
<li>While the manager window is open, the agent asks GitHub's public API for the two public numbers of the project's repository (stars and forks), with no cookie and no token.</li>
<li>The agent only listens on the local address 127.0.0.1 and only accepts the manager's own window, with a secret code created at install time and readable only by your user. The website never talks to your computer: its links only open the manager.</li>
<li>To update itself, the agent downloads the new version from the GitHub Releases and checks the fingerprint (sha256) published on the website and the signature of the version before using it. Without a signature it does not install it.</li>
<li>Specialist Agent has no telemetry and no ads. Affiliate links are labeled, just like on the website.</li>
<li>The liability rules in section {{ref:responsabilidade}} also apply to what you install through Specialist Agent.</li>
</ul>`,
};

export const appPrivacy = {
  pt: (host: string) => `
<ul>
<li>O Specialist Agent roda no seu computador e não pede cadastro.</li>
<li>Ele lê as configurações das IAs que gerencia (${aiSentence('pt')}), em pastas como <code>~/.claude</code> (<code>~/.claude.json</code>), <code>~/.cursor</code>, <code>~/.codex</code> e <code>~/.gemini</code>, as pastas de skills delas, como <code>~/.agents/skills</code>, e o histórico local das sessões do Claude Code (<code>~/.claude/projects</code>) só no seu computador, para mostrar o que está instalado e as suas estatísticas de uso. Nada disso é enviado para nós nem para ninguém.</li>
<li>Para procurar atualizações, ele consulta o GitHub (pelo git) e o site ${host} (os arquivos catalog.json, app.json, community.json e tips.json), sem enviar identificadores. Como em qualquer acesso, esses serviços podem registrar dados técnicos da conexão, como o endereço IP (veja o item {{ref:hospedagem}}).</li>
<li>Enquanto a janela do gerenciador está aberta, o agente pergunta à API pública do GitHub os dois números públicos do repositório do projeto: estrelas e forks. O pedido vai sem cookie e sem token, no máximo uma vez por minuto, e a janela pergunta ao agente, nunca direto ao GitHub. O GitHub pode registrar dados técnicos da conexão, como o IP.</li>
<li>Ao analisar um item de fora do catálogo (<code>specialist-agent analyze</code>), e só depois da sua confirmação, o Specialist Agent consulta o GitHub, o npm, o PyPI e o OSV com o endereço do repositório e o nome e a versão dos pacotes. Nada do que foi lido sai do computador.</li>
<li>Para conferir a assinatura de uma versão nova, o agente busca no Sigstore (sigstore.dev) as chaves públicas do serviço, sem enviar identificadores. O Sigstore pode registrar dados técnicos da conexão, como o IP.</li>
<li>O instalador baixa o agente das Releases do GitHub e uma cópia própria do Node.js, de nodejs.org, que fica na pasta dele. Pelo <code>npx</code>, ele usa o Node.js que já está no computador.</li>
<li>O conector que o Specialist Agent liga nas IAs (${aiSentence('pt')}) é iniciado pela própria IA com o <code>npx</code>, que busca o pacote <code>specialist-agent</code> no registro do npm. O npm pode registrar dados técnicos da conexão, como o IP.</li>
<li>O agente só escuta no endereço local 127.0.0.1, e a conversa entre ele e o gerenciador não sai do seu computador. O site não lê o que você tem instalado.</li>
<li>O Specialist Agent não tem telemetria: não mede o seu uso, não envia relatórios e não rastreia você.</li>
<li>Links de afiliado que aparecem no gerenciador são sinalizados, como no site.</li>
</ul>`,
  en: (host: string) => `
<ul>
<li>Specialist Agent runs on your computer and doesn't ask you to sign up.</li>
<li>It reads the settings of the AIs it manages (${aiSentence('en')}), in folders such as <code>~/.claude</code> (<code>~/.claude.json</code>), <code>~/.cursor</code>, <code>~/.codex</code> and <code>~/.gemini</code>, their skill folders, such as <code>~/.agents/skills</code>, and your local Claude Code session history (<code>~/.claude/projects</code>) only on your computer, to show what is installed and your usage statistics. None of it is sent to us or to anyone else.</li>
<li>To check for updates, it contacts GitHub (through git) and the ${host} website (the catalog.json, app.json, community.json and tips.json files), without sending identifiers. As with any connection, these services may log technical connection data, such as your IP address (see section {{ref:hospedagem}}).</li>
<li>While the manager window is open, the agent asks GitHub's public API for the two public numbers of the project's repository: stars and forks. The request carries no cookie and no token, goes out at most once a minute, and the window asks the agent, never GitHub directly. GitHub may log technical connection data, such as your IP address.</li>
<li>When you analyze something from outside the catalog (<code>specialist-agent analyze</code>), and only after you confirm, Specialist Agent asks GitHub, npm, PyPI and OSV, with the repository address and the name and version of the packages. Nothing that was read leaves your computer.</li>
<li>To check the signature of a new version, the agent fetches the public keys of the Sigstore service (sigstore.dev), without sending identifiers. Sigstore may log technical connection data, such as your IP address.</li>
<li>The installer downloads the agent from the GitHub Releases and its own copy of Node.js, from nodejs.org, kept in its folder. Through <code>npx</code>, it uses the Node.js already on the computer.</li>
<li>The connector Specialist Agent turns on in the AIs (${aiSentence('en')}) is started by the AI itself with <code>npx</code>, which fetches the <code>specialist-agent</code> package from the npm registry. npm may log technical connection data, such as your IP address.</li>
<li>The agent only listens on the local address 127.0.0.1, and the conversation between it and the manager never leaves your computer. The website doesn't read what you have installed.</li>
<li>Specialist Agent has no telemetry: it doesn't measure your usage, send reports or track you.</li>
<li>Affiliate links shown in the manager are labeled, just like on the website.</li>
</ul>`,
};
