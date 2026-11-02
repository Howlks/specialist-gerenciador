// Itens sobre o app para o computador: os mesmos fatos nos termos e na privacidade.
export const appTermos = {
  pt: (n: string) => `
<ul>
<li>O app ${n} roda no seu computador. Ele instala, atualiza, liga e desliga projetos de terceiros, e sempre mostra o plano e pede a sua confirmação antes de mudar alguma coisa.</li>
<li>Para mostrar o que está instalado e as estatísticas de uso, ele lê as configurações do Claude Code (<code>~/.claude</code> e <code>~/.claude.json</code>) e o histórico local das sessões (<code>~/.claude/projects</code>). Essa leitura acontece só no seu computador, e nada disso é enviado para lugar nenhum.</li>
<li>Para procurar atualizações, ele fala com o GitHub (pelo git) e com specialistagent.com.br (os arquivos catalog.json e app.json), sem mandar nenhum identificador seu.</li>
<li>O site só conversa com o app pelo endereço local 127.0.0.1, depois que você conecta os dois, e só a partir do site oficial.</li>
<li>O app não tem telemetria. Conteúdo patrocinado e links de afiliado aparecem sinalizados, como no site.</li>
<li>As regras de responsabilidade do item 3 também valem para o que você instala pelo app.</li>
</ul>`,
  en: (n: string) => `
<ul>
<li>The ${n} app runs on your computer. It installs, updates, enables and disables third-party projects, and it always shows you the plan and asks for your confirmation before changing anything.</li>
<li>To show what is installed and your usage statistics, it reads your Claude Code settings (<code>~/.claude</code> and <code>~/.claude.json</code>) and your local session history (<code>~/.claude/projects</code>). This happens only on your computer, and none of it is sent anywhere.</li>
<li>To check for updates, it contacts GitHub (through git) and specialistagent.com.br (the catalog.json and app.json files), without sending any identifier of yours.</li>
<li>The website only talks to the app through the local address 127.0.0.1, after you connect the two, and only from the official website.</li>
<li>The app has no telemetry. Sponsored content and affiliate links are labeled, just like on the website.</li>
<li>The liability rules in section 3 also apply to what you install through the app.</li>
</ul>`,
};

export const appPrivacidade = {
  pt: () => `
<ul>
<li>O app roda no seu computador e não pede cadastro.</li>
<li>Ele lê as configurações do Claude Code (<code>~/.claude</code> e <code>~/.claude.json</code>) e o histórico local das sessões (<code>~/.claude/projects</code>) só no seu computador, para mostrar o que está instalado e as suas estatísticas de uso. Nada disso é enviado para nós nem para ninguém.</li>
<li>Para procurar atualizações, ele consulta o GitHub (pelo git) e o site specialistagent.com.br (os arquivos catalog.json e app.json), sem enviar identificadores. Como em qualquer acesso, esses serviços podem registrar dados técnicos da conexão, como o endereço IP (veja o item 4).</li>
<li>O site só conversa com o app pelo endereço local 127.0.0.1, depois que você conecta os dois, e só a partir do site oficial. Essa conversa não sai do seu computador.</li>
<li>O app não tem telemetria: não mede o seu uso, não envia relatórios e não rastreia você.</li>
<li>Patrocínios e links de afiliado que aparecem no app são sinalizados, como no site.</li>
</ul>`,
  en: () => `
<ul>
<li>The app runs on your computer and doesn't ask you to sign up.</li>
<li>It reads your Claude Code settings (<code>~/.claude</code> and <code>~/.claude.json</code>) and your local session history (<code>~/.claude/projects</code>) only on your computer, to show what is installed and your usage statistics. None of it is sent to us or to anyone else.</li>
<li>To check for updates, it contacts GitHub (through git) and the specialistagent.com.br website (the catalog.json and app.json files), without sending identifiers. As with any connection, these services may log technical connection data, such as your IP address (see section 4).</li>
<li>The website only talks to the app through the local address 127.0.0.1, after you connect the two, and only from the official website. That conversation never leaves your computer.</li>
<li>The app has no telemetry: it doesn't measure your usage, send reports or track you.</li>
<li>Sponsorships and affiliate links shown in the app are labeled, just like on the website.</li>
</ul>`,
};
