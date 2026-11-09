// Textos de ajuda, em português.
import type { Catalog } from '@specialist-agent/core/types'
import type { Command } from './args.ts'
import { c, say, BRAND, CLI } from './ui.ts'

const row = (cmd: string, desc: string, alias = '') => say(`    ${cmd.padEnd(21)}${alias ? (desc + '  ').padEnd(46) + c.dim(alias) : desc}`)

function general(version: string) {
  say()
  say(`  ${c.bold(BRAND)} ${c.dim(version)}`)
  say('  Gerenciador de pacotes de IA: mods, skills, plugins, conectores MCP e programas para o Claude Code e para IA no seu PC.')
  say()
  say('  ' + c.bold('Comece por aqui'))
  say(`    ${CLI} abrir          ${c.dim('liga o agente local e abre o gerenciador (Windows, Mac e Linux)')}`)
  say()
  say('  ' + c.bold('Ou use pelo terminal'))
  say(`    ${CLI} <comando> [opções]`)
  say()
  say('  ' + c.bold('Comandos'))
  row('abrir [itens]', 'Abre o gerenciador (instala o agente na 1ª vez)', 'app, open')
  row('agente <ação>', 'Liga, desliga, confere ou remove o agente local', 'agent')
  row('catalogo [busca]', 'Lista os projetos do catálogo', 'catalog')
  row('catalogo <id>', 'Mostra tudo sobre um projeto')
  row('combos [id]', 'Combos prontos de projetos', 'packs')
  row('instalar <alvos>', 'Instala projetos, combos ou um código SA-', 'install')
  row('voltar <id>', 'Volta um item para a versão de antes da atualização', 'rollback')
  row('pc', 'Mostra o que roda bem no seu computador', 'doctor')
  row('pro', `${BRAND} Pro (ainda não disponível) e como apoiar o projeto`)
  row('mcp', 'Conector para o Claude buscar no catálogo e pedir instalações', 'conector')
  row('ajuda [comando]', 'Mostra esta ajuda', 'help')
  row('versao', 'Mostra a versão', '--version')
  say()
  say('  ' + c.bold('Exemplos'))
  say(`    ${CLI} abrir`)
  say(`    ${CLI} catalogo voz`)
  say(`    ${CLI} instalar combo:canal --simular`)
  say(`    ${CLI} pc --gpu nvidia --vram 8 --ram 16`)
  say()
  say(`  Mais detalhes de um comando: ${CLI} ajuda instalar`)
  say()
}

const TOPICS: Partial<Record<Command, (cat: Catalog | null) => void>> = {
  app() {
    say(`  ${c.bold(`${CLI} abrir [itens...] [--sem-janela]`)}  ${c.dim('app, open')}`)
    say('  Liga o agente local (só em 127.0.0.1) e abre o gerenciador numa janela do navegador.')
    say('  Na primeira vez, instala o agente na sua pasta de usuário, com atalho e início automático, sem administrador.')
    say('  Com itens, abre já com o plano de instalação deles para você confirmar.')
    say()
    say('  ' + c.bold('Exemplos'))
    say(`    ${CLI} abrir`)
    say(`    ${CLI} abrir superpowers context7`)
  },
  agente() {
    say(`  ${c.bold(`${CLI} agente <ação>`)}  ${c.dim('agent')}`)
    say('  O agente local é quem instala, atualiza e remove as coisas no computador e serve a janela do gerenciador.')
    say()
    say('  ' + c.bold('Ações'))
    row('status', 'mostra se está ligado e a versão instalada')
    row('iniciar [--fundo]', 'liga o agente (no terminal, ou em segundo plano)', 'start')
    row('parar', 'desliga o agente', 'stop')
    row('configurar', 'cria os atalhos, o início automático e os links do site (o instalador usa)', 'setup')
    row('remover [--tudo]', 'tira o agente do computador (--tudo apaga também os ajustes)', 'uninstall')
    say()
    say('  ' + c.bold('Opções do configurar'))
    row('--sem-inicio', 'não liga sozinho ao entrar no computador', '--no-autostart')
    row('--sem-atalho', 'no Windows, sem atalho na área de trabalho', '--no-desktop')
    row('--sem-protocolo', 'não registra os links specialist-agent:// do site', '--no-protocol')
  },
  voltar() {
    say(`  ${c.bold(`${CLI} voltar <id> [--sim]`)}  ${c.dim('rollback')}`)
    say('  Volta um item para a versão guardada antes da última atualização feita pelo gerenciador.')
    say('  Mostra para qual versão vai e o código do plano, e pede confirmação (ou use --sim).')
    say()
    say('  ' + c.bold('Exemplo'))
    say(`    ${CLI} voltar superpowers`)
  },
  link() {
    say(`  ${c.bold(`${CLI} link <specialist-agent://...>`)}`)
    say('  O que o sistema roda quando você clica em Instalar ou Remover no site. Liga o agente, se precisar,')
    say('  e abre o gerenciador com o plano. Nada é instalado ou removido sem a sua confirmação na janela.')
    say()
    say('  ' + c.bold('Exemplos'))
    say(`    ${CLI} link "specialist-agent://instalar?ids=ollama,combo:ia-local"`)
    say(`    ${CLI} link "specialist-agent://remover?ids=ollama"`)
  },
  catalogo(cat) {
    say(`  ${c.bold(`${CLI} catalogo [busca...] [opções]`)}  ${c.dim('catalog')}`)
    say('  Lista os projetos, dos mais estrelados para os menos. Com um id, mostra tudo sobre ele.')
    say()
    say('  ' + c.bold('Opções'))
    row('--tipo <tipo>', cat ? Object.keys(cat.tipos).join(', ') : 'plugin, mod, skill, mcp, app, lib, cli', '--type')
    row('--categoria <cat>', cat ? Object.keys(cat.categorias).slice(0, 8).join(', ') + '...' : 'voz, video, img, codigo...', '--category')
    row('--onde <lugar>', cat ? Object.keys(cat.ambientes).join(', ') : 'chat, ccweb, ccpc, app', '--where')
    row('--todos', `inclui os projetos novos, com menos de ${cat ? cat.limiteEstrelas : 500} estrelas`, '--all')
    row('--atualizar', 'baixa o catálogo mais novo antes', '--update')
    row('--sistema <nome>', 'no detalhe, mostra os comandos de win, mac ou linux', '--os')
    say()
    say('  ' + c.bold('Exemplos'))
    say(`    ${CLI} catalogo ollama`)
    say(`    ${CLI} catalogo video --onde app`)
    say(`    ${CLI} catalogo --tipo mod`)
  },
  combos() {
    say(`  ${c.bold(`${CLI} combos [id]`)}  ${c.dim('packs')}`)
    say('  Mostra os combos prontos. Com um id, mostra o que vem em cada um.')
    say()
    say('  ' + c.bold('Exemplos'))
    say(`    ${CLI} combos`)
    say(`    ${CLI} combos canal`)
    say(`    ${CLI} instalar combo:canal`)
  },
  instalar() {
    say(`  ${c.bold(`${CLI} instalar <alvos...> [opções]`)}  ${c.dim('install')}`)
    say('  Instala um ou mais projetos de uma vez. Antes, mostra o plano com todos os comandos.')
    say()
    say('  ' + c.bold('Alvos'))
    row('ollama open-webui', `ids de projetos (veja com: ${CLI} catalogo)`)
    row('combo:canal', `um combo pronto (veja com: ${CLI} combos)`)
    row('SA-...', 'um código de setup; também aceita PLUG- e PAC-')
    say()
    say('  ' + c.bold('Opções'))
    row('--simular', 'só mostra o plano, não instala nada', '--dry-run')
    row('--sim', 'instala sem perguntar', '--yes, -y')
    row('--avancado', 'junto do --sim, confirma que leu os avisos de uso avançado', '--advanced')
    row('--gpu --vram --ram', 'informa a placa e a memória, se a detecção errar')
    row('--atualizar', 'baixa o catálogo mais novo antes', '--update')
    row('--sistema <nome>', 'com --simular, mostra o plano para win, mac ou linux', '--os')
    say()
    say('  Os programas ficam na pasta SpecialistAgent, dentro da sua pasta de usuário.')
  },
  pc() {
    say(`  ${c.bold(`${CLI} pc [opções]`)}  ${c.dim('doctor')}`)
    say('  Descobre a placa de vídeo e a memória e diz quais programas rodam bem no seu computador.')
    say()
    say('  ' + c.bold('Opções'))
    row('--gpu <marca>', 'nvidia, amd, intel, apple ou none')
    row('--vram <GB>', 'memória da placa de vídeo, por exemplo 8')
    row('--ram <GB>', 'memória do computador, por exemplo 16')
  },
  pro() {
    say(`  ${c.bold(`${CLI} pro [instalar] [nome...]`)}`)
    say(`  Diz como apoiar o projeto. O ${BRAND} Pro ainda não abriu; quem já tem acesso instala os pacotes no projeto aberto.`)
    say()
    say('  ' + c.bold('Exemplos'))
    say(`    ${CLI} pro`)
    say(`    ${CLI} pro instalar`)
  },
  mcp() {
    say(`  ${c.bold(`${CLI} mcp`)}  ${c.dim('conector')}`)
    say('  Liga o Specialist Agent ao Claude Code (ou a outro agente) como conector MCP. O Claude busca no catálogo,')
    say('  vê os packs, confere o seu PC e monta o plano. Instalar mesmo só com a sua confirmação no app.')
    say()
    say('  ' + c.bold('Para ligar no Claude Code'))
    say(`    claude mcp add --scope user specialist-agent -- npx -y ${CLI} mcp`)
  },
  versao() {
    say(`  ${c.bold(`${CLI} versao`)}  ${c.dim('--version')}`)
    say('  Mostra a versão instalada.')
  },
}

export function printHelp(topic: Command | null | undefined, { version = '', catalog = null }: { version?: string; catalog?: Catalog | null } = {}): void {
  const show = topic && topic !== 'ajuda' ? TOPICS[topic] : undefined
  if (!show) return general(version)
  say()
  show(catalog)
  say()
}
