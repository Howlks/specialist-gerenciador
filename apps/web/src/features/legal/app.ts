// Itens sobre o Specialist Agent no computador (o agente local e o gerenciador): os mesmos fatos nos termos e na privacidade.
export const appTermos = {
  pt: (n: string) => `
<ul>
<li>O ${n} roda no seu computador: um agente local, instalado na sua pasta de usuário sem administrador, e o gerenciador, que abre no navegador. Ele instala, atualiza, liga e desliga projetos de terceiros, e sempre mostra o plano e pede a sua confirmação antes de mudar alguma coisa.</li>
<li>Para mostrar o que está instalado e as estatísticas de uso, ele lê as configurações do Claude Code (<code>~/.claude</code> e <code>~/.claude.json</code>) e o histórico local das sessões (<code>~/.claude/projects</code>). Essa leitura acontece só no seu computador, e nada disso é enviado para lugar nenhum.</li>
<li>Para procurar atualizações, ele fala com o GitHub (pelo git) e com specialistagent.com.br (os arquivos catalog.json e app.json), sem mandar nenhum identificador seu.</li>
<li>O agente só escuta no endereço local 127.0.0.1 e só aceita a janela do próprio gerenciador, com um código secreto criado na instalação e guardado só para o seu usuário. O site não conversa com o seu computador: os links dele só abrem o gerenciador.</li>
<li>Para se atualizar, o agente baixa a versão nova das Releases do GitHub e confere a impressão digital (sha256) publicada no site antes de usar.</li>
<li>O Specialist Agent não tem telemetria. Conteúdo patrocinado e links de afiliado aparecem sinalizados, como no site.</li>
<li>As regras de responsabilidade do item 3 também valem para o que você instala pelo Specialist Agent.</li>
</ul>`,
  en: (n: string) => `
<ul>
<li>${n} runs on your computer: a local agent, installed in your user folder without administrator rights, and the manager, which opens in your browser. It installs, updates, enables and disables third-party projects, and it always shows you the plan and asks for your confirmation before changing anything.</li>
<li>To show what is installed and your usage statistics, it reads your Claude Code settings (<code>~/.claude</code> and <code>~/.claude.json</code>) and your local session history (<code>~/.claude/projects</code>). This happens only on your computer, and none of it is sent anywhere.</li>
<li>To check for updates, it contacts GitHub (through git) and specialistagent.com.br (the catalog.json and app.json files), without sending any identifier of yours.</li>
<li>The agent only listens on the local address 127.0.0.1 and only accepts the manager's own window, with a secret code created at install time and readable only by your user. The website never talks to your computer: its links only open the manager.</li>
<li>To update itself, the agent downloads the new version from the GitHub Releases and checks the fingerprint (sha256) published on the website before using it.</li>
<li>Specialist Agent has no telemetry. Sponsored content and affiliate links are labeled, just like on the website.</li>
<li>The liability rules in section 3 also apply to what you install through Specialist Agent.</li>
</ul>`,
};

export const appPrivacidade = {
  pt: () => `
<ul>
<li>O Specialist Agent roda no seu computador e não pede cadastro.</li>
<li>Ele lê as configurações do Claude Code (<code>~/.claude</code> e <code>~/.claude.json</code>) e o histórico local das sessões (<code>~/.claude/projects</code>) só no seu computador, para mostrar o que está instalado e as suas estatísticas de uso. Nada disso é enviado para nós nem para ninguém.</li>
<li>Para procurar atualizações, ele consulta o GitHub (pelo git) e o site specialistagent.com.br (os arquivos catalog.json e app.json), sem enviar identificadores. Como em qualquer acesso, esses serviços podem registrar dados técnicos da conexão, como o endereço IP (veja o item 4).</li>
<li>O agente só escuta no endereço local 127.0.0.1, e a conversa entre ele e o gerenciador não sai do seu computador. O site não lê o que você tem instalado.</li>
<li>O Specialist Agent não tem telemetria: não mede o seu uso, não envia relatórios e não rastreia você.</li>
<li>Patrocínios e links de afiliado que aparecem no gerenciador são sinalizados, como no site.</li>
</ul>`,
  en: () => `
<ul>
<li>Specialist Agent runs on your computer and doesn't ask you to sign up.</li>
<li>It reads your Claude Code settings (<code>~/.claude</code> and <code>~/.claude.json</code>) and your local session history (<code>~/.claude/projects</code>) only on your computer, to show what is installed and your usage statistics. None of it is sent to us or to anyone else.</li>
<li>To check for updates, it contacts GitHub (through git) and the specialistagent.com.br website (the catalog.json and app.json files), without sending identifiers. As with any connection, these services may log technical connection data, such as your IP address (see section 4).</li>
<li>The agent only listens on the local address 127.0.0.1, and the conversation between it and the manager never leaves your computer. The website doesn't read what you have installed.</li>
<li>Specialist Agent has no telemetry: it doesn't measure your usage, send reports or track you.</li>
<li>Sponsorships and affiliate links shown in the manager are labeled, just like on the website.</li>
</ul>`,
};
