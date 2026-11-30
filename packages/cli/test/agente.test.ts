// O agente no computador: carregador, atalhos e início automático de cada sistema, instalar e remover.
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { criarControlador } from '@specialist-agent/core/node/controlador/controlador'
import { describe, expect, it } from 'vitest'
import { CARREGADOR, caminhos } from '../src/agente/caminhos.ts'
import { ErroRemocaoParcial, PREFIXO_AVISO, configurar, copiarPacote, itensGuardados, linhaApagarDepois, linhaRepetirRemocao, marcarVersao, nodeDeGerenciador, remover, renomearComPaciencia, versaoDaPasta } from '../src/agente/instalacao.ts'
import { MARCA_PATH_MUDOU, MARCA_PATH_MUDOU_SEM_COPIA, cabecalhoWindows, comandoWindows, desktopAbrirLinux, desktopInicioLinux, executavelMac, infoPlistMac, launchAgentMac, linhasAtalhosWindows, linhasPathWindows, linhasSobrasWindows, linhasTirarAtalhosWindows, linhasTirarPathWindows, scriptConfigurarWindows, scriptRemoverWindows } from '../src/agente/sistemas.ts'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-cli-agente-'))

describe('atalhos e início automático', () => {
  const alvo = { node: 'C:\\Users\\Ana D\'Ávila\\node.exe', carregador: 'C:\\Users\\Ana D\'Ávila\\.specialist-agent\\agente\\iniciar.mjs', versao: '3.2.0', agenteDir: 'C:\\A', bin: 'C:\\B', logs: 'C:\\L', inicioAutomatico: true, areaDeTrabalho: true }

  it('Windows: atalhos, entrada em Aplicativos e PATH do usuário, com aspas seguras', () => {
    const s = scriptConfigurarWindows({ ...alvo, icone: 'C:\\A\\icone.ico', tamanhoKb: 2048 })
    expect(s).toContain("$s.TargetPath = 'C:\\Users\\Ana D''Ávila\\node.exe'")
    expect(s).toContain('function PastaDe($nome) { [Environment]::GetFolderPath($nome) }')
    expect(s).toContain("Atalho 'Programs' 'Specialist Agent' '\"C:\\Users\\Ana D''Ávila\\.specialist-agent\\agente\\iniciar.mjs\" abrir'")
    expect(s).toContain("Atalho 'Desktop' 'Specialist Agent' ")
    expect(s).toContain("Atalho 'Startup' 'Specialist Agent (agente)' ")
    expect(s).toContain('agente iniciar --fundo')
    expect(s).toContain('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SpecialistAgent')
    expect(s).toContain('agente remover')
    expect(s).not.toContain('HKLM')
    // Sem início automático e sem atalho, o que uma configuração anterior criou sai (#128).
    const semNada = scriptConfigurarWindows({ ...alvo, inicioAutomatico: false, areaDeTrabalho: false, icone: 'x', tamanhoKb: 1 })
    expect(semNada).toContain("SemAtalho 'Startup' 'Specialist Agent (agente)'")
    expect(semNada).toContain("SemAtalho 'Desktop' 'Specialist Agent'")
    expect(semNada).not.toMatch(/^Atalho '(Desktop|Startup)'/m)
    expect(s).not.toMatch(/^SemAtalho /m)
    // Pasta especial ausente não derruba a lista do remover: cada atalho entra sozinho, pela mesma função.
    const remover = scriptRemoverWindows('C:\\B')
    expect(remover).toContain('function PastaDe($nome) { [Environment]::GetFolderPath($nome) }')
    for (const atalho of ["'Programs' 'Specialist Agent'", "'Desktop' 'Specialist Agent'", "'Startup' 'Specialist Agent (agente)'"]) expect(remover).toContain(`$atalhos += @(ArquivoDoAtalho ${atalho})`)
    expect(s + semNada + remover).not.toContain('Join-Path ([Environment]::GetFolderPath')
    // O PATH do usuário é lido e gravado cru, pelo registro: nada de SetEnvironmentVariable('Path'), que grava texto fixo.
    for (const script of [s, scriptRemoverWindows('C:\\B')]) {
      expect(script).toContain('DoNotExpandEnvironmentNames')
      expect(script).not.toMatch(/SetEnvironmentVariable\('Path'/)
    }
    expect(s).toContain("[IO.File]::WriteAllText('C:\\A\\path-antes.txt', $p")
    expect(s).toContain(`[Console]::Out.WriteLine('${MARCA_PATH_MUDOU}')`)
    // O remover confere o que ficou e sai com 1.
    expect(scriptRemoverWindows('C:\\B')).toContain('if ($sobras.Count) {')
    expect(scriptRemoverWindows('C:\\B')).toContain('exit 1')
    expect(comandoWindows('C:\\n\\node.exe', 'C:\\a\\iniciar.mjs')).toBe('@echo off\r\nsetlocal DisableDelayedExpansion\r\n"C:\\n\\node.exe" "C:\\a\\iniciar.mjs" %*\r\n')
    // O .cmd que chamou o remover ainda está rodando: as pastas saem depois, com cada caminho entre aspas.
    expect(linhaApagarDepois(['C:\\Users\\Tom & Ana\\.specialist-agent\\bin', 'C:\\N'])).toBe('"ping -n 3 127.0.0.1 >nul & rmdir /s /q "C:\\Users\\Tom & Ana\\.specialist-agent\\bin" & rmdir /s /q "C:\\N""')
  })

  it('Mac: app que abre o gerenciador e LaunchAgent que deixa a atualização reiniciar', () => {
    expect(infoPlistMac('3.2.0')).toContain('<key>LSUIElement</key><true/>')
    expect(executavelMac("/Users/ana/n'ode", '/Users/ana/x.mjs')).toContain("exec '/Users/ana/n'\\''ode' '/Users/ana/x.mjs' abrir")
    const plist = launchAgentMac({ node: '/a&b/node', carregador: '/c/iniciar.mjs', logs: '/l' })
    expect(plist).toContain('<string>/a&amp;b/node</string>')
    expect(plist).toContain('<key>AbandonProcessGroup</key><true/>')
    expect(plist).toContain('<key>KeepAlive</key><false/>')
  })

  it('Linux: entrada no menu e início da sessão com o Exec escapado', () => {
    expect(desktopAbrirLinux({ node: '/home/a/node', carregador: '/home/a/$x.mjs' }, '/i.png')).toContain('Exec="/home/a/node" "/home/a/\\$x.mjs" "abrir"')
    expect(desktopInicioLinux({ node: '/n', carregador: '/c' })).toContain('"agente" "iniciar" "--fundo"')
  })

  it('Linux: % no caminho vira %% no Exec (senão é código de campo)', () => {
    expect(desktopAbrirLinux({ node: '/home/a/100%/node', carregador: '/home/a/%u.mjs' }, '/i.png')).toContain('Exec="/home/a/100%%/node" "/home/a/%%u.mjs" "abrir"')
  })
})

describe('Windows: comando com acento, PATH do usuário e remoção que confere (#128)', () => {
  const semRun = () => ({ status: 0, stdout: '', stderr: '' })
  const foraDoWindows = process.platform !== 'win32'
  const reg = (...args: string[]) => spawnSync('reg.exe', args, { encoding: 'utf8' })
  const aspas = (s: string) => "'" + s.replace(/'/g, "''") + "'"
  const linhasDe = (saida: string) => saida.split(/\r?\n/).filter(Boolean)
  /** Roda linhas no PowerShell do Windows, como o agente faz (UTF-16 em base64, saída lida como UTF-8, sem janela). */
  const psCru = (linhas: string[]) => spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(linhas.join('\n'), 'utf16le').toString('base64')], { encoding: 'utf8', windowsHide: true, timeout: 60000 })
  const ps = (linhas: string[], preferencia: 'Stop' | 'SilentlyContinue' = 'Stop') => psCru([`$ErrorActionPreference = '${preferencia}'`, ...linhas])

  it('o .cmd fica só em ASCII quando o caminho está na pasta do usuário, e dobra o %', () => {
    const cmd = comandoWindows('C:\\Users\\João\\.specialist-agent\\node\\node.exe', 'C:\\Users\\João\\.specialist-agent\\agente\\iniciar.mjs', 'C:\\Users\\João')
    expect(cmd).toBe('@echo off\r\nsetlocal DisableDelayedExpansion\r\n"%USERPROFILE%\\.specialist-agent\\node\\node.exe" "%USERPROFILE%\\.specialist-agent\\agente\\iniciar.mjs" %*\r\n')
    expect(comandoWindows('C:\\Program Files\\nodejs\\node.exe', 'c:\\users\\joão\\x\\iniciar.mjs', 'C:\\Users\\João\\')).toContain('"C:\\Program Files\\nodejs\\node.exe" "%USERPROFILE%\\x\\iniciar.mjs" %*')
    expect(comandoWindows('C:\\100%\\node.exe', 'C:\\a\\i.mjs')).toContain('"C:\\100%%\\node.exe"')
    // Fora da pasta do usuário e com acento: o console vai para UTF-8 só enquanto o comando roda.
    const fora = comandoWindows('D:\\Programação\\node.exe', 'D:\\Programação\\iniciar.mjs', 'C:\\Users\\João')
    expect(fora.startsWith('@echo off\r\nsetlocal DisableDelayedExpansion\r\nfor /f ')).toBe(true)
    expect(fora.match(/setlocal/g)).toHaveLength(1)
    expect(fora).toContain('chcp 65001 >nul\r\n"D:\\Programação\\node.exe" "D:\\Programação\\iniciar.mjs" %*\r\n')
    expect(fora).toContain('if defined SA_PAGINA chcp %SA_PAGINA% >nul')
    expect(fora.endsWith('exit /b %SA_SAIDA%\r\n')).toBe(true)
  })

  it.skipIf(foraDoWindows)('o .cmd roda de verdade numa pasta com acento, pelos dois caminhos, e devolve o código de saída', () => {
    const perfil = join(tmp(), 'João Sá')
    mkdirSync(join(perfil, 'sub'), { recursive: true })
    const eco = join(perfil, 'sub', 'eco.mjs')
    writeFileSync(eco, 'console.log(JSON.stringify(process.argv.slice(2)))\nprocess.exit(3)\n')
    const arquivo = join(perfil, 'specialist-agent.cmd')
    const comPerfil = comandoWindows(process.execPath, eco, perfil)
    const semPerfil = comandoWindows(process.execPath, eco)
    expect(comPerfil).not.toContain('chcp')
    expect(semPerfil).toContain('chcp 65001')
    for (const texto of [comPerfil, semPerfil]) {
      writeFileSync(arquivo, texto)
      const r = spawnSync('cmd.exe', ['/d', '/s', '/c', `""${arquivo}" um "dois tres""`], { encoding: 'utf8', windowsVerbatimArguments: true, env: { ...process.env, USERPROFILE: perfil }, timeout: 30000 })
      expect(r.stdout).toContain('["um","dois tres"]')
      expect(r.status).toBe(3)
    }
  }, 60000)

  // Com a expansão atrasada ligada (cmd /v:on, ou pelo registro), o cmd come o ! do caminho, até o que vem de %USERPROFILE%.
  it.skipIf(foraDoWindows)('o .cmd abre um caminho com ! com a expansão atrasada ligada ou desligada, pelos dois caminhos', () => {
    const perfil = join(tmp(), 'Ana! Sá')
    mkdirSync(join(perfil, 'sub'), { recursive: true })
    const eco = join(perfil, 'sub', 'eco.mjs')
    writeFileSync(eco, 'console.log(JSON.stringify(process.argv.slice(2)))\nprocess.exit(3)\n')
    const comPerfil = comandoWindows(process.execPath, eco, perfil)
    const semPerfil = comandoWindows(process.execPath, eco)
    expect(comPerfil).not.toContain('chcp')
    expect(semPerfil).toContain('chcp 65001')
    for (const texto of [comPerfil, semPerfil]) {
      writeFileSync(join(perfil, 'specialist-agent.cmd'), texto)
      for (const expansao of ['/v:off', '/v:on']) {
        // O .cmd é chamado pelo nome, da própria pasta: na linha de comando, o /v:on comeria o ! antes de o .cmd abrir.
        const r = spawnSync('cmd.exe', [expansao, '/d', '/s', '/c', '".\\specialist-agent.cmd um "dois tres""'], { cwd: perfil, encoding: 'utf8', windowsVerbatimArguments: true, env: { ...process.env, USERPROFILE: perfil }, timeout: 30000 })
        expect(r.stdout, expansao).toContain('["um","dois tres"]')
        expect(r.status, expansao).toBe(3)
      }
    }
  }, 60000)

  it('com a chave de um teste, o script não leva o aviso que abre o ambiente de verdade', () => {
    const aviso = "SetEnvironmentVariable('SPECIALIST_AGENT_AVISO'"
    for (const linhas of [linhasPathWindows('C:\\B', 'C:\\c.txt', 'Software\\Teste'), linhasTirarPathWindows('C:\\B', 'Software\\Teste')]) expect(linhas.join('\n')).not.toContain(aviso)
    for (const linhas of [linhasPathWindows('C:\\B', 'C:\\c.txt'), linhasTirarPathWindows('C:\\B')]) expect(linhas.join('\n')).toContain(aviso)
  })

  // Roda o PowerShell de verdade, mas numa chave só do teste: a Environment do usuário não é tocada.
  it.skipIf(foraDoWindows)('o PATH do usuário mantém o tipo e as variáveis, e a cópia guarda o valor de antes', () => {
    const chave = `Software\\SpecialistAgentTeste-${process.pid}-${Date.now()}`
    const ver = () => {
      const m = /Path\s+(REG_\w+)\s+(.*)/.exec(reg('query', `HKCU\\${chave}`, '/v', 'Path').stdout)
      return m ? [m[1], m[2]!.trim()] : null
    }
    const bin = 'C:\\Users\\Ana\\.specialist-agent\\bin'
    const copia = join(tmp(), 'path-antes.txt')
    try {
      reg('add', `HKCU\\${chave}`, '/v', 'Path', '/t', 'REG_EXPAND_SZ', '/d', '%USERPROFILE%\\bin;C:\\x;', '/f')
      expect(linhasDe(ps(linhasPathWindows(bin, copia, chave)).stdout)).toEqual([MARCA_PATH_MUDOU])
      expect(ver()).toEqual(['REG_EXPAND_SZ', `%USERPROFILE%\\bin;C:\\x;${bin}`])
      expect(readFileSync(copia, 'utf8')).toBe('%USERPROFILE%\\bin;C:\\x;')
      // De novo: a pasta já está lá, nada muda e nada é avisado.
      expect(ps(linhasPathWindows(bin, copia, chave)).stdout).not.toContain(MARCA_PATH_MUDOU)
      expect(ver()).toEqual(['REG_EXPAND_SZ', `%USERPROFILE%\\bin;C:\\x;${bin}`])
      ps(linhasTirarPathWindows(bin, chave))
      expect(ver()).toEqual(['REG_EXPAND_SZ', '%USERPROFILE%\\bin;C:\\x'])
      // Sem a pasta no PATH, o remover não regrava o valor.
      reg('add', `HKCU\\${chave}`, '/v', 'Path', '/t', 'REG_SZ', '/d', 'C:\\a;;C:\\b;', '/f')
      ps(linhasTirarPathWindows(bin, chave))
      expect(ver()).toEqual(['REG_SZ', 'C:\\a;;C:\\b;'])
      // Texto simples continua texto simples.
      ps(linhasPathWindows(bin, copia, chave))
      expect(ver()).toEqual(['REG_SZ', `C:\\a;;C:\\b;${bin}`])
      // PATH ausente ou vazio: não há valor de antes. A cópia de outra instalação sai e a marca é outra.
      const ausente = () => reg('delete', `HKCU\\${chave}`, '/v', 'Path', '/f')
      const vazio = () => reg('add', `HKCU\\${chave}`, '/v', 'Path', '/t', 'REG_SZ', '/d', '', '/f')
      for (const [preparar, tipo] of [[ausente, 'REG_EXPAND_SZ'], [vazio, 'REG_SZ']] as const) {
        preparar()
        writeFileSync(copia, 'valor de outra instalação')
        expect(linhasDe(ps(linhasPathWindows(bin, copia, chave)).stdout)).toEqual([MARCA_PATH_MUDOU_SEM_COPIA])
        expect(existsSync(copia)).toBe(false)
        expect(ver()).toEqual([tipo, bin])
      }
    } finally {
      reg('delete', `HKCU\\${chave}`, '/f')
    }
  }, 120000)

  it.skipIf(foraDoWindows)('o fim do script de remover lista o que ficou e sai com 1; sem sobra, sai com 0', () => {
    const chave = `Software\\SpecialistAgentTeste-${process.pid}-${Date.now()}-sobras`
    const bin = 'C:\\Users\\Ana\\.specialist-agent\\bin'
    const dir = tmp()
    const ficou = join(dir, 'ficou.lnk')
    writeFileSync(ficou, 'x')
    const atalhos = `$atalhos = @(${aspas(ficou)}, ${aspas(join(dir, 'saiu.lnk'))})`
    try {
      reg('add', `HKCU\\${chave}`, '/v', 'Path', '/t', 'REG_EXPAND_SZ', '/d', `C:\\x;${bin}`, '/f')
      const comSobra = ps([atalhos, `$bin = ${aspas(bin)}`, ...linhasSobrasWindows([`HKCU:\\${chave}`, `HKCU:\\${chave}-nao-existe`], chave)], 'SilentlyContinue')
      expect(comSobra.stdout.split(/\r?\n/).filter(Boolean)).toEqual([ficou, `HKCU:\\${chave}`, 'PATH'])
      expect(comSobra.status).toBe(1)
      rmSync(ficou)
      const limpo = ps([atalhos, ...linhasTirarPathWindows(bin, chave), ...linhasSobrasWindows([`HKCU:\\${chave}-nao-existe`], chave)], 'SilentlyContinue')
      expect(limpo.stdout.trim()).toBe('')
      expect(limpo.status).toBe(0)
    } finally {
      reg('delete', `HKCU\\${chave}`, '/f')
    }
  }, 120000)

  // Os .lnk do teste ficam em pastas temporárias: o menu Iniciar, a área de trabalho e a pasta Inicializar de verdade não entram.
  it.skipIf(foraDoWindows)('atalhos em pastas de teste: o configurar cria e tira, o remover tira, e pasta ausente é pulada com SEM-PASTA', () => {
    const dir = tmp()
    const pastas = { Programs: join(dir, 'Programas'), Desktop: join(dir, 'Área de Trabalho'), Startup: join(dir, 'Inicializar') }
    for (const p of Object.values(pastas)) mkdirSync(p)
    const alvo = { node: process.execPath, carregador: join(dir, 'iniciar.mjs'), icone: join(dir, 'icone.ico') }
    const lnk = { Programs: join(pastas.Programs, 'Specialist Agent.lnk'), Desktop: join(pastas.Desktop, 'Specialist Agent.lnk'), Startup: join(pastas.Startup, 'Specialist Agent (agente).lnk') }
    const existem = () => [existsSync(lnk.Programs), existsSync(lnk.Desktop), existsSync(lnk.Startup)]
    const cfg = (areaDeTrabalho: boolean, inicioAutomatico: boolean, p = pastas) => {
      const r = psCru([...cabecalhoWindows('Stop'), ...linhasAtalhosWindows({ ...alvo, areaDeTrabalho, inicioAutomatico }, p)])
      return [r.status, r.stderr, linhasDe(r.stdout)]
    }
    expect(cfg(true, true)).toEqual([0, '', []])
    expect(existem()).toEqual([true, true, true])
    const lido = psCru([...cabecalhoWindows('Stop'), `$s = (New-Object -ComObject WScript.Shell).CreateShortcut(${aspas(lnk.Startup)})`, '[Console]::Out.WriteLine($s.TargetPath)', '[Console]::Out.WriteLine($s.Arguments)'])
    expect(linhasDe(lido.stdout)).toEqual([process.execPath, `"${alvo.carregador}" agente iniciar --fundo`])
    // Sem o atalho pedido, o que a configuração anterior criou sai.
    expect(cfg(false, false)).toEqual([0, '', []])
    expect(existem()).toEqual([true, false, false])
    // Área de trabalho ausente: o script não para (parava, até com --sem-atalho) e avisa.
    const semDesktop = { ...pastas, Desktop: '' }
    expect(cfg(false, true, semDesktop)).toEqual([0, '', ['SEM-PASTA Desktop']])
    expect(cfg(true, true, semDesktop)).toEqual([0, '', ['SEM-PASTA Desktop']])
    expect(existem()).toEqual([true, false, true])
    expect(cfg(true, false, { Programs: '', Desktop: '', Startup: '' })).toEqual([0, '', ['SEM-PASTA Programs', 'SEM-PASTA Desktop', 'SEM-PASTA Startup']])
    // O remover, com a conferência de sobras do fim (a chave do teste não existe: nada é criado no registro).
    expect(cfg(true, true)).toEqual([0, '', []])
    const chave = `Software\\SpecialistAgentTeste-${process.pid}-${Date.now()}-pastas`
    const rem = (p = pastas) => {
      const r = psCru([...cabecalhoWindows('SilentlyContinue'), ...linhasTirarAtalhosWindows(p), `$bin = ${aspas('C:\\B')}`, ...linhasSobrasWindows([`HKCU:\\${chave}`], chave)])
      return [r.status, linhasDe(r.stdout)]
    }
    // Sem a área de trabalho, os outros dois saem (antes a lista inteira caía e nenhum saía) e o script sai com 0.
    expect(rem(semDesktop)).toEqual([0, ['SEM-PASTA Desktop']])
    expect(existem()).toEqual([false, true, false])
    expect(rem()).toEqual([0, []])
    expect(existem()).toEqual([false, false, false])
    // Atalho que não sai continua sendo sobra, ao lado do aviso de pasta.
    mkdirSync(join(lnk.Programs, 'preso'), { recursive: true })
    expect(rem({ ...pastas, Startup: '' })).toEqual([1, ['SEM-PASTA Startup', lnk.Programs]])
  }, 180000)

  it('pasta especial ausente vira aviso: o configurar só afirma o atalho que criou e o remover diz que o de lá ficou', () => {
    const c = caminhos('win', tmp())
    const base = { os: 'win' as const, c, node: 'C:\\node\\node.exe', versao: '3.2.0', distDir: join(tmp(), 'dist') }
    const com = (stdout: string, status = 0) => () => ({ status, stdout, stderr: '' })
    const avisos = (feito: string[]) => feito.filter((f) => f.startsWith(PREFIXO_AVISO)).map((f) => f.slice(PREFIXO_AVISO.length))
    const ligaSozinho = 'o agente liga sozinho quando você entra no computador'
    const normal = configurar({ ...base, inicioAutomatico: true, areaDeTrabalho: true, run: semRun })
    expect(normal).toContain('atalho no menu Iniciar e na área de trabalho')
    expect(normal).toContain(ligaSozinho)
    expect(avisos(normal)).toEqual([])
    const semDuas = configurar({ ...base, inicioAutomatico: true, areaDeTrabalho: true, run: com('SEM-PASTA Desktop\r\nSEM-PASTA Startup\r\n') })
    expect(semDuas).toContain('atalho no menu Iniciar')
    expect(semDuas).not.toContain(ligaSozinho)
    expect(avisos(semDuas)).toEqual(['a pasta da área de trabalho não foi encontrada, então o atalho de lá não foi criado', 'a pasta Inicializar não foi encontrada, então o agente não vai ligar sozinho quando você entrar no computador'])
    // Sem atalho e sem início pedidos, o script só ia tirar o que havia: o aviso diz que o de lá ficou.
    const soTirava = configurar({ ...base, inicioAutomatico: false, areaDeTrabalho: false, run: com('SEM-PASTA Programs\r\nSEM-PASTA Desktop\r\nSEM-PASTA Startup\r\n') })
    expect(soTirava.some((f) => f.startsWith('atalho '))).toBe(false)
    expect(avisos(soTirava)).toEqual(['a pasta do menu Iniciar não foi encontrada, então o atalho de lá não foi criado', 'a pasta da área de trabalho não foi encontrada: se havia um atalho lá, ele ficou', 'a pasta Inicializar não foi encontrada: se havia um atalho lá, ele ficou'])
    // No remover, a linha SEM-PASTA não é sobra: vira aviso, com ou sem outra coisa que ficou.
    let parou: ErroRemocaoParcial | undefined
    try {
      remover({ os: 'win', c, tudo: false, run: com('SEM-PASTA Desktop\r\nPATH\r\n', 1) })
    } catch (e) {
      parou = e as ErroRemocaoParcial
    }
    expect(parou).toBeInstanceOf(ErroRemocaoParcial)
    expect(parou!.message).toContain('(ficou no Windows: PATH)')
    expect(avisos(parou!.feito)).toEqual(['a pasta da área de trabalho não foi encontrada: se havia um atalho lá, ele ficou'])
    expect(() => remover({ os: 'win', c, tudo: false, run: com('SEM-PASTA Desktop\r\n', 1) })).toThrow(/PowerShell não terminou/)
    expect(avisos(remover({ os: 'win', c, tudo: false, run: com('SEM-PASTA Startup\r\n'), apagarDepois: () => undefined }))).toEqual(['a pasta Inicializar não foi encontrada: se havia um atalho lá, ele ficou'])
  })

  it('os dois scripts começam calando o progresso e pondo a saída em UTF-8; o de configurar leva o trap', () => {
    const comum = ["$ProgressPreference = 'SilentlyContinue'", '[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false']
    const trap = 'trap { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }'
    expect(cabecalhoWindows('Stop')).toEqual([...comum, "$ErrorActionPreference = 'Stop'", trap])
    expect(cabecalhoWindows('SilentlyContinue')).toEqual([...comum, "$ErrorActionPreference = 'SilentlyContinue'"])
    const configurar = scriptConfigurarWindows({ node: 'C:\\n.exe', carregador: 'C:\\A\\iniciar.mjs', versao: '3.2.0', agenteDir: 'C:\\A', bin: 'C:\\B', logs: 'C:\\L', icone: 'C:\\A\\icone.ico', tamanhoKb: 1, inicioAutomatico: true, areaDeTrabalho: true })
    expect(configurar.split('\n').slice(0, 4)).toEqual(cabecalhoWindows('Stop'))
    expect(scriptRemoverWindows('C:\\B').split('\n').slice(0, 3)).toEqual(cabecalhoWindows('SilentlyContinue'))
    expect(scriptRemoverWindows('C:\\B')).not.toContain('trap {')
  })

  // O mesmo spawnSync do `rodar` (saída lida como UTF-8), com um trecho no lugar do script inteiro.
  it.skipIf(foraDoWindows)('com o cabeçalho, o erro do script chega legível ao Node e o caminho com acento chega inteiro', () => {
    const caminho = 'C:\\Users\\João\\OneDrive\\Área de Trabalho\\Specialist Agent.lnk'
    const falha = psCru([...cabecalhoWindows('Stop'), '$ws = New-Object -ComObject WScript.Shell', `throw ${aspas(`não deu em ${caminho}`)}`, "[Console]::Out.WriteLine('não chega aqui')"])
    expect(falha.stderr.trim()).toBe(`não deu em ${caminho}`)
    expect(falha.stderr).not.toContain('CLIXML')
    expect(falha.stdout).toBe('')
    expect(falha.status).toBe(1)
    // Erro de um comando (não só de um throw): também sai como texto e para o script.
    const comando = psCru([...cabecalhoWindows('Stop'), "Join-Path '' 'x.lnk'", "[Console]::Out.WriteLine('não chega aqui')"])
    expect(comando.stderr.trim()).not.toBe('')
    expect(comando.stderr).not.toMatch(/CLIXML|<Objs/)
    expect(comando.stdout).toBe('')
    expect(comando.status).toBe(1)
    // A linha de uma sobra, como o script de remover escreve.
    const sobra = psCru([...cabecalhoWindows('SilentlyContinue'), `[Console]::Out.WriteLine(${aspas(caminho)})`, 'exit 1'])
    expect(linhasDe(sobra.stdout)).toEqual([caminho])
    expect(sobra.stderr).toBe('')
    expect(sobra.status).toBe(1)
  }, 120000)

  // Só o analisador: os scripts inteiros mexem em atalhos e chaves de verdade e nunca rodam nos testes.
  it.skipIf(foraDoWindows)('os scripts inteiros do Windows não têm erro de sintaxe no PowerShell', () => {
    const dir = tmp()
    const alvo = { node: "C:\\Users\\Ana D'Ávila\\node.exe", carregador: 'C:\\A\\iniciar.mjs', versao: '3.2.0', agenteDir: 'C:\\A', bin: 'C:\\B', logs: 'C:\\L', icone: 'C:\\A\\icone.ico', tamanhoKb: 1 }
    const scripts = {
      configurar: scriptConfigurarWindows({ ...alvo, inicioAutomatico: true, areaDeTrabalho: true }),
      semAtalhos: scriptConfigurarWindows({ ...alvo, inicioAutomatico: false, areaDeTrabalho: false, protocolo: false }),
      remover: scriptRemoverWindows('C:\\B'),
      // Apóstrofo curvo no nome do usuário: o PowerShell também fecha o texto com ele.
      aspaCurva: scriptConfigurarWindows({ ...alvo, node: `C:\\Users\\D${String.fromCharCode(0x2019)}Angelo\\node.exe`, bin: `C:\\Users\\D${String.fromCharCode(0x2019)}Angelo\\bin`, inicioAutomatico: true, areaDeTrabalho: true }),
      removerAspaCurva: scriptRemoverWindows(`C:\\Users\\D${String.fromCharCode(0x2018)}Angelo\\bin`),
    }
    for (const [nome, texto] of Object.entries(scripts)) {
      const arquivo = join(dir, `${nome}.ps1`)
      // Com a marca de UTF-8 no começo, o PowerShell 5.1 lê os acentos do arquivo.
      writeFileSync(arquivo, String.fromCharCode(0xfeff) + texto)
      const r = ps(['$erros = $null', `[void][System.Management.Automation.Language.Parser]::ParseFile(${aspas(arquivo)}, [ref]$null, [ref]$erros)`, '$erros | ForEach-Object { [Console]::Out.WriteLine($_.Message) }', 'exit @($erros).Count'])
      expect(r.stdout.trim(), nome).toBe('')
      expect(r.status, nome).toBe(0)
    }
  }, 120000)

  it('configurar avisa quando o PATH do usuário mudou e quando o Node é de um gerenciador de versões', () => {
    const c = caminhos('win', tmp())
    const base = { os: 'win' as const, c, versao: '3.2.0', distDir: join(tmp(), 'dist'), inicioAutomatico: false, areaDeTrabalho: false }
    const mudou = configurar({ ...base, node: 'C:\\node\\node.exe', run: () => ({ status: 0, stdout: `${MARCA_PATH_MUDOU}\r\n`, stderr: '' }) })
    expect(mudou.some((f) => f.includes('PATH do seu usuário') && f.includes(join(c.raiz, 'path-antes.txt')))).toBe(true)
    expect(mudou.some((f) => f.startsWith(PREFIXO_AVISO))).toBe(false)
    // PATH que estava vazio: mudou, mas não há cópia para citar.
    const semCopia = configurar({ ...base, node: 'C:\\node\\node.exe', run: () => ({ status: 0, stdout: `${MARCA_PATH_MUDOU_SEM_COPIA}\r\n`, stderr: '' }) })
    expect(semCopia.some((f) => f.includes('PATH do seu usuário') && f.includes('vazio'))).toBe(true)
    expect(semCopia.join(' ')).not.toContain('path-antes.txt')
    const igual = configurar({ ...base, node: 'C:\\Users\\a\\AppData\\Local\\mise\\installs\\node\\24.1.0\\node.exe', run: semRun })
    expect(igual.some((f) => f.includes('PATH do seu usuário'))).toBe(false)
    expect(igual.some((f) => f.startsWith(PREFIXO_AVISO) && f.includes('gerenciador de versões'))).toBe(true)
    // O Node do próprio agente (a pasta node/ da instalação) não gera aviso, nem com o perfil chamado como um gerenciador.
    const perfilVolta = caminhos('win', join(tmp(), 'volta'))
    const proprio = configurar({ ...base, c: perfilVolta, node: join(perfilVolta.node, 'node.exe'), run: semRun })
    expect(proprio.some((f) => f.startsWith(PREFIXO_AVISO))).toBe(false)
    // No mesmo perfil, um Node de fora da instalação continua avisando.
    const deFora = configurar({ ...base, c: perfilVolta, node: join(perfilVolta.home, 'bin', 'node.exe'), run: semRun })
    expect(deFora.some((f) => f.startsWith(PREFIXO_AVISO) && f.includes('gerenciador de versões'))).toBe(true)
  })

  it('nodeDeGerenciador reconhece nvm, fnm, volta, mise, asdf e o link do nvm do Windows; nome parecido não conta', () => {
    const mesmo = (p: string) => p
    const sim = ['C:\\Users\\a\\AppData\\Roaming\\nvm\\v22.18.0\\node.exe', 'C:\\Users\\a\\AppData\\Local\\mise\\installs\\node\\24\\node.exe', 'C:\\Users\\a\\AppData\\Local\\mise\\shims\\node.exe', '/home/a/.nvm/versions/node/v24.1.0/bin/node', '/home/a/.local/share/mise/installs/node/24/bin/node', '/home/a/.volta/bin/node', '/run/user/1000/fnm_multishells/123/bin/node', '/home/a/.asdf/shims/node', '/home/a/.nvs/node/24.1.0/x64/bin/node', 'C:\\Users\\a\\AppData\\Local\\nvs\\node\\24.1.0\\x64\\node.exe']
    const nao = ['C:\\Program Files\\nodejs\\node.exe', '/usr/bin/node', '/home/voltaire/bin/node', 'C:\\Users\\nvmaria\\node.exe', '/opt/hostedtoolcache/node/24.1.0/x64/bin/node']
    for (const p of sim) expect(nodeDeGerenciador(p, mesmo), p).toBe(true)
    for (const p of nao) expect(nodeDeGerenciador(p, mesmo), p).toBe(false)
    expect(nodeDeGerenciador('C:\\Program Files\\nodejs\\node.exe', () => 'C:\\Users\\a\\AppData\\Roaming\\nvm\\v22.18.0\\node.exe')).toBe(true)
    const semArquivo = () => {
      throw new Error('ENOENT')
    }
    expect(nodeDeGerenciador('/x/node', semArquivo)).toBe(false)
  })

  it('remover: PowerShell que falha não apaga as pastas e diz o que ficou', () => {
    const c = caminhos('win', tmp())
    mkdirSync(join(c.agente, 'versoes'), { recursive: true })
    mkdirSync(c.bin, { recursive: true })
    const depois: string[][] = []
    const apagarDepois = (pastas: string[]) => void depois.push(pastas)
    let erro: unknown
    try {
      remover({ os: 'win', c, tudo: false, apagarDepois, run: () => ({ status: 1, stdout: 'PATH\r\nHKCU:\\Software\\Classes\\specialist-agent\r\n', stderr: '' }) })
    } catch (e) {
      erro = e
    }
    expect(erro).toBeInstanceOf(ErroRemocaoParcial)
    expect((erro as Error).message).toContain('PATH, HKCU:\\Software\\Classes\\specialist-agent')
    // A mensagem diz que as pastas continuam no lugar, e elas continuam mesmo.
    expect((erro as Error).message).toContain('As pastas do agente continuam no lugar: rode o remover de novo.')
    expect((erro as Error).message).not.toContain('.saindo')
    expect(existsSync(join(c.agente, 'versoes'))).toBe(true)
    expect(existsSync(c.agente + '.saindo')).toBe(false)
    expect(existsSync(c.bin)).toBe(true)
    // PowerShell que nem terminou (tempo esgotado ou não abriu): também para.
    expect(() => remover({ os: 'win', c, tudo: false, apagarDepois, run: () => ({ status: -1, stdout: '', stderr: '' }) })).toThrow(/PowerShell não terminou/)
    expect(existsSync(join(c.agente, 'versoes'))).toBe(true)
    // Nenhuma pasta foi para a fila de apagar depois (bin e node saem por lá, uns 2 segundos mais tarde).
    expect(depois).toEqual([])
  })

  it('remover: a troca de nome é só uma prova; a pasta do agente está no lugar enquanto o PowerShell roda', () => {
    const c = caminhos('win', tmp())
    const saindo = c.agente + '.saindo'
    mkdirSync(join(c.agente, 'versoes'), { recursive: true })
    const trocas: string[][] = []
    const vistos: boolean[][] = []
    const run = () => {
      // Quem interrompe o comando aqui (Ctrl+C, janela fechada) fica com a pasta inteira, no nome certo.
      vistos.push([existsSync(join(c.agente, 'versoes')), existsSync(saindo)])
      return semRun()
    }
    remover({ os: 'win', c, tudo: false, run, apagarDepois: () => undefined, renomear: (de, para) => (trocas.push([de, para]), renameSync(de, para)) })
    expect(trocas).toEqual([[c.agente, saindo], [saindo, c.agente]])
    expect(vistos).toEqual([[true, false]])
    expect(existsSync(c.agente)).toBe(false)
    expect(existsSync(saindo)).toBe(false)
  })

  it('remover: se a volta da prova falha, o erro diz onde a pasta ficou e como repetir; a vez seguinte devolve a pasta', () => {
    const c = caminhos('win', tmp())
    const saindo = c.agente + '.saindo'
    mkdirSync(join(c.agente, 'versoes'), { recursive: true })
    writeFileSync(join(c.agente, 'iniciar.mjs'), CARREGADOR)
    const chamadas: string[] = []
    const depois: string[][] = []
    const apagarDepois = (pastas: string[]) => void depois.push(pastas)
    let trocas = 0
    const soAIda = (de: string, para: string) => {
      if (++trocas > 1) throw Object.assign(new Error('EPERM: operation not permitted, rename'), { code: 'EPERM' })
      renameSync(de, para)
    }
    let erro: unknown
    try {
      remover({ os: 'win', c, tudo: false, apagarDepois, run: (cmd) => (chamadas.push(cmd), semRun()), renomear: soAIda, esperar: () => undefined })
    } catch (e) {
      erro = e
    }
    // Nada saiu: não é remoção parcial. A mensagem não diz que a pasta está no lugar, porque não está.
    expect(erro).toBeInstanceOf(Error)
    expect(erro).not.toBeInstanceOf(ErroRemocaoParcial)
    expect((erro as Error).message).toContain(saindo)
    // Quem instalou pelo site não tem npx: a primeira saída é o carregador que ficou em agente.saindo, com o Node em uso.
    const pelaPasta = linhaRepetirRemocao(process.execPath, join(saindo, 'iniciar.mjs'), false).linha
    expect((erro as Error).message).toContain(pelaPasta)
    expect((erro as Error).message.indexOf(pelaPasta)).toBeLessThan((erro as Error).message.indexOf('npx specialist-agent agente remover'))
    expect((erro as Error).message).toContain('npx specialist-agent agente remover')
    expect((erro as Error).message).not.toContain('continuam no lugar')
    expect(chamadas).toEqual([])
    expect(depois).toEqual([])
    expect(existsSync(c.agente)).toBe(false)
    expect(existsSync(join(saindo, 'versoes'))).toBe(true)
    // De novo, com a pasta ainda em agente.saindo: sem conseguir devolver, para antes de tudo e diz onde ela está.
    const presa = () => {
      throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' })
    }
    let outra: unknown
    try {
      remover({ os: 'win', c, tudo: true, apagarDepois, run: (cmd) => (chamadas.push(cmd), semRun()), renomear: presa, esperar: () => undefined })
    } catch (e) {
      outra = e
    }
    expect((outra as Error).message).toMatch(/agente\.saindo[\s\S]*npx specialist-agent agente remover --tudo/)
    // Quem pediu --tudo repete com --tudo.
    expect((outra as Error).message).toContain(linhaRepetirRemocao(process.execPath, join(saindo, 'iniciar.mjs'), true).linha)
    expect(chamadas).toEqual([])
    // Sem o carregador na pasta de saída, a mensagem não promete o que não abre: fica só o npx.
    rmSync(join(saindo, 'iniciar.mjs'))
    expect(() => remover({ os: 'win', c, tudo: false, apagarDepois, run: semRun, renomear: presa, esperar: () => undefined })).toThrow(/rode: npx specialist-agent agente remover$/)
    writeFileSync(join(saindo, 'iniciar.mjs'), CARREGADOR)
    // Devolvida ao nome certo, a remoção segue; com o PowerShell falhando, a pasta está mesmo no lugar.
    expect(() => remover({ os: 'win', c, tudo: false, apagarDepois, run: () => ({ status: 1, stdout: 'PATH\r\n', stderr: '' }) })).toThrow(/As pastas do agente continuam no lugar/)
    expect(existsSync(join(c.agente, 'versoes'))).toBe(true)
    expect(existsSync(saindo)).toBe(false)
    expect(depois).toEqual([])
    // Interrompida de novo no meio da prova e repetida com tudo certo: sai tudo.
    renameSync(c.agente, saindo)
    remover({ os: 'win', c, tudo: false, apagarDepois, run: semRun })
    expect(existsSync(c.agente)).toBe(false)
    expect(existsSync(saindo)).toBe(false)
    expect(depois).toEqual([[c.bin, c.node]])
  })

  it('a linha de repetir o remover só leva aspas quando o caminho pede, e então é do cmd', () => {
    const node = 'C:\\Users\\João\\.specialist-agent\\node\\node.exe'
    const carregador = 'C:\\Users\\João\\.specialist-agent\\agente.saindo\\iniciar.mjs'
    expect(linhaRepetirRemocao(node, carregador, false)).toEqual({ linha: `${node} ${carregador} agente remover`, soCmd: false })
    expect(linhaRepetirRemocao(node, carregador, true).linha).toBe(`${node} ${carregador} agente remover --tudo`)
    // Espaço, & ou parênteses: com aspas o cmd abre; o PowerShell leria a linha como um texto, não como um comando.
    for (const pasta of ['C:\\Program Files\\nodejs', 'C:\\Tom & Ana', 'C:\\Node (x86)', "C:\\D'Ávila", 'C:\\a$b']) {
      const n = pasta + '\\node.exe'
      expect(linhaRepetirRemocao(n, carregador, false), pasta).toEqual({ linha: `"${n}" "${carregador}" agente remover`, soCmd: true })
    }
    expect(linhaRepetirRemocao(node, 'C:\\Users\\João Sá\\.specialist-agent\\agente.saindo\\iniciar.mjs', false).soCmd).toBe(true)
  })

  // O remover de verdade não roda aqui: a versão instalada é falsa e só faz o que ele faz logo no começo (devolve a pasta).
  it.skipIf(foraDoWindows)('a linha de repetir abre o carregador de dentro de agente.saindo, no cmd e no PowerShell de verdade, e a pasta volta', () => {
    for (const nome of ['perfil', 'João & Sá']) {
      const c = caminhos('win', join(realpathSync.native(tmp()), nome))
      const saindo = c.agente + '.saindo'
      const dist = join(c.versoes, '9.9.9', 'dist')
      mkdirSync(dist, { recursive: true })
      writeFileSync(c.carregador, CARREGADOR)
      writeFileSync(c.atual, JSON.stringify({ versao: '9.9.9' }) + '\n')
      writeFileSync(
        join(dist, 'specialist-agent.mjs'),
        [
          "import { renameSync, writeFileSync } from 'node:fs'",
          "import { dirname, join } from 'node:path'",
          "import { fileURLToPath } from 'node:url'",
          "const saindo = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')",
          "const agente = saindo.replace(/\\.saindo$/, '')",
          'renameSync(saindo, agente)',
          "writeFileSync(join(agente, 'chegou.json'), JSON.stringify(process.argv.slice(2)))",
          '',
        ].join('\n'),
      )
      let trocas = 0
      const soAIda = (de: string, para: string) => {
        if (++trocas > 1) throw Object.assign(new Error('EPERM: operation not permitted, rename'), { code: 'EPERM' })
        renameSync(de, para)
      }
      let erro: unknown
      try {
        remover({ os: 'win', c, tudo: false, apagarDepois: () => undefined, run: semRun, renomear: soAIda, esperar: () => undefined })
      } catch (e) {
        erro = e
      }
      const { linha, soCmd } = linhaRepetirRemocao(process.execPath, join(saindo, 'iniciar.mjs'), false)
      expect((erro as Error).message, nome).toContain(linha)
      expect((erro as Error).message.includes('Prompt de Comando'), nome).toBe(soCmd)
      if (nome !== 'perfil') expect(soCmd, nome).toBe(true)
      const chegou = join(c.agente, 'chegou.json')
      const conferir = (onde: string, r: { status: number | null; stderr: string }) => {
        expect(r.status, `${nome}, ${onde}: ${r.stderr}`).toBe(0)
        expect(JSON.parse(readFileSync(chegou, 'utf8')), `${nome}, ${onde}`).toEqual(['agente', 'remover'])
        expect(existsSync(saindo), `${nome}, ${onde}`).toBe(false)
      }
      expect(existsSync(c.agente)).toBe(false)
      conferir('cmd', spawnSync('cmd.exe', ['/d', '/s', '/c', `"${linha}"`], { encoding: 'utf8', windowsVerbatimArguments: true, windowsHide: true, timeout: 30000 }))
      // Sem aspas, a mesma linha serve no PowerShell; com aspas, a mensagem manda usar o cmd.
      if (!soCmd) {
        rmSync(chegou)
        renameSync(c.agente, saindo)
        conferir('PowerShell', psCru([linha]))
      }
    }
  }, 60000)

  it('remover: sobra de uma remoção antiga (agente.saindo ao lado de agente) sai antes da prova', () => {
    const c = caminhos('win', tmp())
    const saindo = c.agente + '.saindo'
    mkdirSync(join(c.agente, 'versoes'), { recursive: true })
    mkdirSync(join(saindo, 'versoes', '3.1.0'), { recursive: true })
    remover({ os: 'win', c, tudo: false, run: semRun, apagarDepois: () => undefined })
    expect(existsSync(c.agente)).toBe(false)
    expect(existsSync(saindo)).toBe(false)
  })

  it('remover: pasta do agente em uso para antes de tirar qualquer coisa', () => {
    const c = caminhos('win', tmp())
    mkdirSync(c.agente, { recursive: true })
    const chamadas: string[] = []
    const esperas: number[] = []
    let tentativas = 0
    const emUso = () => {
      tentativas++
      throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' })
    }
    const depois: string[][] = []
    expect(() => remover({ os: 'win', c, tudo: false, run: (cmd) => (chamadas.push(cmd), semRun()), renomear: emUso, esperar: (ms) => void esperas.push(ms), apagarDepois: (pastas) => void depois.push(pastas) })).toThrow(/em uso \(EBUSY\)/)
    // Insiste por uns 4 segundos antes de desistir: o antivírus solta o arquivo logo.
    expect(tentativas).toBe(8)
    expect(esperas).toEqual([100, 200, 400, 800, 800, 800, 800])
    expect(chamadas).toEqual([])
    expect(depois).toEqual([])
    expect(existsSync(c.agente)).toBe(true)
  })

  it('remover: arquivo preso só por instantes não impede a remoção; erro que não é de arquivo preso não insiste', () => {
    const c = caminhos('win', tmp())
    mkdirSync(join(c.agente, 'versoes'), { recursive: true })
    let tentativas = 0
    const presoDuasVezes = (de: string, para: string) => {
      if (++tentativas <= 2) throw Object.assign(new Error('EPERM: operation not permitted, rename'), { code: 'EPERM' })
      renameSync(de, para)
    }
    remover({ os: 'win', c, tudo: false, run: semRun, renomear: presoDuasVezes, esperar: () => undefined, apagarDepois: () => undefined })
    // Três tentativas na ida da prova e uma na volta.
    expect(tentativas).toBe(4)
    expect(existsSync(c.agente)).toBe(false)
    let outras = 0
    const semPasta = () => {
      outras++
      throw Object.assign(new Error('ENOENT: no such file or directory'), { code: 'ENOENT' })
    }
    expect(() => renomearComPaciencia('a', 'b', semPasta, () => undefined)).toThrow(/ENOENT/)
    expect(outras).toBe(1)
  })

  it('remover: com tudo certo, a pasta do agente sai na hora e as outras vão para depois (bin e node; com --tudo, a raiz)', () => {
    const c = caminhos('win', tmp())
    mkdirSync(join(c.agente, 'versoes', '3.2.0'), { recursive: true })
    const depois: string[][] = []
    const apagarDepois = (pastas: string[]) => void depois.push(pastas)
    const feito = remover({ os: 'win', c, tudo: false, run: semRun, apagarDepois })
    expect(existsSync(c.agente)).toBe(false)
    expect(existsSync(c.agente + '.saindo')).toBe(false)
    expect(feito.join(' ')).toContain('atalhos')
    expect(feito.some((f) => f.startsWith(PREFIXO_AVISO))).toBe(false)
    expect(depois).toEqual([[c.bin, c.node]])
    const tudo = caminhos('win', tmp())
    mkdirSync(join(tudo.agente, 'versoes', '3.2.0'), { recursive: true })
    remover({ os: 'win', c: tudo, tudo: true, run: semRun, apagarDepois })
    expect(existsSync(tudo.agente)).toBe(false)
    expect(depois).toEqual([[c.bin, c.node], [tudo.raiz]])
  })

  it('remover: pasta do agente que não apaga na hora vai para depois com as outras, e o comando avisa', () => {
    const c = caminhos('win', tmp())
    mkdirSync(join(c.agente, 'versoes', '3.2.0'), { recursive: true })
    const depois: string[][] = []
    const presa = () => {
      throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' })
    }
    const feito = remover({ os: 'win', c, tudo: false, run: semRun, apagar: presa, apagarDepois: (pastas) => void depois.push(pastas) })
    expect(depois).toEqual([[c.bin, c.node, c.agente]])
    expect(existsSync(c.agente)).toBe(true)
    expect(feito.some((f) => f.startsWith(PREFIXO_AVISO) && f.includes(c.agente))).toBe(true)
  })
})

describe('copiar o pacote para a pasta do usuário', () => {
  // No Windows, com o Node 22.18 ou 24.3, o fs.cpSync derruba o processo neste caminho: com ele, este teste nem termina.
  it('funciona com acento e espaço no caminho', () => {
    const home = join(tmp(), 'João Sá')
    const c = caminhos('win', home)
    const pkg = join(home, 'npx', 'package')
    mkdirSync(join(pkg, 'dist', 'interface', 'assets'), { recursive: true })
    writeFileSync(join(pkg, 'dist', 'specialist-agent.mjs'), 'export {}')
    writeFileSync(join(pkg, 'dist', 'interface', 'assets', 'a.js'), 'x')
    writeFileSync(join(pkg, 'package.json'), '{"version":"3.2.0"}')
    const destino = copiarPacote(pkg, c, '3.2.0')
    expect(destino).toBe(join(c.versoes, '3.2.0'))
    expect(readFileSync(join(destino, 'dist', 'interface', 'assets', 'a.js'), 'utf8')).toBe('x')
    expect(readFileSync(join(destino, 'dist', 'specialist-agent.mjs'), 'utf8')).toBe('export {}')
    expect(readFileSync(join(destino, 'package.json'), 'utf8')).toBe('{"version":"3.2.0"}')
  })
})

describe('instalar, configurar e remover (Linux, pasta falsa)', () => {
  it('copia o pacote, aponta o carregador, cria atalho e início, e remove sem tocar no que foi instalado', () => {
    const home = tmp()
    const c = caminhos('linux', home)
    const pkg = join(tmp(), 'package')
    mkdirSync(join(pkg, 'dist', 'icones'), { recursive: true })
    writeFileSync(join(pkg, 'dist', 'specialist-agent.mjs'), 'export {}')
    writeFileSync(join(pkg, 'dist', 'icones', 'icone.png'), 'png')
    writeFileSync(join(pkg, 'package.json'), '{"version":"3.2.0"}')
    const destino = copiarPacote(pkg, c, '3.2.0')
    expect(versaoDaPasta(join(destino, 'dist'), c)).toBe('3.2.0')
    expect(versaoDaPasta(join(pkg, 'dist'), c)).toBeNull()
    marcarVersao(c, '3.1.0')
    marcarVersao(c, '3.2.0')
    expect(JSON.parse(readFileSync(c.atual, 'utf8'))).toEqual({ versao: '3.2.0', anterior: '3.1.0' })
    expect(readFileSync(c.carregador, 'utf8')).toBe(CARREGADOR)
    const chamadas: string[] = []
    const feito = configurar({ os: 'linux', c, node: '/usr/bin/node', versao: '3.2.0', distDir: join(destino, 'dist'), inicioAutomatico: true, areaDeTrabalho: false, run: (cmd) => (chamadas.push(cmd), { status: 0, stdout: '', stderr: '' }) })
    expect(feito.join(' ')).toContain('menu de aplicativos')
    expect(existsSync(join(home, '.local', 'share', 'applications', 'specialist-agent.desktop'))).toBe(true)
    expect(existsSync(join(home, '.config', 'autostart', 'specialist-agent-agente.desktop'))).toBe(true)
    expect(readFileSync(c.comando, 'utf8')).toContain(c.carregador)
    // O Windows não guarda o bit de execução: o chmod só vale no Mac e no Linux.
    if (process.platform !== 'win32') expect(statSync(c.comando).mode & 0o111).toBeTruthy()
    expect(readFileSync(join(c.agente, 'icone.png'), 'utf8')).toBe('png')
    writeFileSync(join(c.raiz, 'app-settings.json'), '{}')
    remover({ os: 'linux', c, tudo: false, run: () => ({ status: 0, stdout: '', stderr: '' }) })
    expect(existsSync(c.agente)).toBe(false)
    expect(existsSync(c.comando)).toBe(false)
    expect(existsSync(join(home, '.config', 'autostart', 'specialist-agent-agente.desktop'))).toBe(false)
    expect(existsSync(join(c.raiz, 'app-settings.json'))).toBe(true)
    remover({ os: 'linux', c, tudo: true, run: () => ({ status: 0, stdout: '', stderr: '' }) })
    expect(existsSync(c.raiz)).toBe(false)
  })
})

describe('comando do terminal de outra origem (Linux, pasta falsa)', () => {
  const semRun = () => ({ status: 0, stdout: '', stderr: '' })
  const base = () => {
    const home = tmp()
    const c = caminhos('linux', home)
    mkdirSync(dirname(c.comando), { recursive: true })
    return { home, c }
  }
  const cfg = (c: ReturnType<typeof caminhos>) => configurar({ os: 'linux', c, node: '/usr/bin/node', versao: '3.2.0', distDir: join(c.agente, 'x'), inicioAutomatico: false, areaDeTrabalho: false, run: semRun })

  it('não regrava um arquivo que não é do agente e o remover não o apaga', () => {
    const { c } = base()
    writeFileSync(c.comando, '#!/bin/sh\necho npm\n')
    const feito = cfg(c)
    expect(readFileSync(c.comando, 'utf8')).toBe('#!/bin/sh\necho npm\n')
    expect(feito.join(' ')).toContain('não foi criado')
    expect(feito.some((f) => f.startsWith(PREFIXO_AVISO))).toBe(true)
    const rem = remover({ os: 'linux', c, tudo: false, run: semRun })
    expect(rem.some((f) => f.startsWith(PREFIXO_AVISO) && f.includes('ficou no lugar'))).toBe(true)
    expect(readFileSync(c.comando, 'utf8')).toBe('#!/bin/sh\necho npm\n')
  })

  it('não segue link simbólico: o alvo fica como estava e o link não é apagado', () => {
    const { c } = base()
    const alvo = join(tmp(), 'bin-do-npm')
    writeFileSync(alvo, 'npm-original')
    try {
      symlinkSync(alvo, c.comando)
    } catch {
      return // Windows sem permissão de link: o Linux e o Mac do CI cobrem
    }
    cfg(c)
    expect(readFileSync(alvo, 'utf8')).toBe('npm-original')
    remover({ os: 'linux', c, tudo: false, run: semRun })
    expect(lstatSync(c.comando).isSymbolicLink()).toBe(true)
  })

  it('regrava o próprio comando (instalação nova por cima da antiga)', () => {
    const { c } = base()
    cfg(c)
    const segundo = cfg(c)
    expect(segundo.join(' ')).not.toContain('não foi criado')
    expect(segundo.some((f) => f.startsWith(PREFIXO_AVISO))).toBe(false)
    expect(readFileSync(c.comando, 'utf8')).toContain(c.carregador)
  })
})

describe('remover --tudo não apaga o que a pessoa guardou (R3)', () => {
  const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')
  const semRun = () => ({ status: 0, stdout: '', stderr: '' })
  const casa = () => {
    const home = tmp()
    const c = caminhos('linux', home)
    mkdirSync(c.agente, { recursive: true })
    writeFileSync(join(c.raiz, 'app-settings.json'), '{}')
    return { home, c }
  }
  const guardado = (c: ReturnType<typeof caminhos>) => {
    mkdirSync(join(c.raiz, 'biblioteca'), { recursive: true })
    writeFileSync(join(c.raiz, 'biblioteca', 'manifesto.json'), JSON.stringify({ versao: 1, guardados: [{ id: 'a' }, { id: 'b' }], criados: [], perfis: {} }))
  }
  const desligadoSkill = (c: ReturnType<typeof caminhos>) => mkdirSync(join(c.raiz, 'disabled', 'skills', 'minha'), { recursive: true })
  const desligadoMcp = (c: ReturnType<typeof caminhos>) => {
    mkdirSync(join(c.raiz, 'disabled'), { recursive: true })
    writeFileSync(join(c.raiz, 'disabled', 'mcp.json'), JSON.stringify({ supabase: {}, figma: {} }))
  }
  const comando = (home: string, ...args: string[]) => spawnSync(process.execPath, [MAIN, 'agente', ...args], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', SA_HOME: home, HOME: home, USERPROFILE: home }, timeout: 60000 })

  it('conta o que está guardado e o que está desligado; arquivo ilegível conta como cheio', () => {
    const { c } = casa()
    expect(itensGuardados(c)).toEqual({ guardados: 0, desligados: 0, ilegiveis: [], outros: [] })
    guardado(c)
    desligadoSkill(c)
    desligadoMcp(c)
    expect(itensGuardados(c)).toEqual({ guardados: 2, desligados: 3, ilegiveis: [], outros: [] })
    writeFileSync(join(c.raiz, 'biblioteca', 'manifesto.json'), '{ // x\n}')
    writeFileSync(join(c.raiz, 'disabled', 'mcp.json'), '{"a":{},}')
    const r = itensGuardados(c)
    expect(r.ilegiveis).toEqual([join(c.raiz, 'biblioteca', 'manifesto.json'), join(c.raiz, 'disabled', 'mcp.json')])
    expect(r.desligados).toBe(1)
  })

  it('com item guardado ou desligado, --tudo sai com 1 e nada some, e a mensagem diz o que fazer', () => {
    for (const montar of [[guardado], [desligadoSkill], [desligadoMcp], [guardado, desligadoSkill, desligadoMcp]]) {
      const { home, c } = casa()
      for (const m of montar) m(c)
      const r = comando(home, 'remover', '--tudo')
      expect(r.status).toBe(1)
      const saida = r.stdout + r.stderr
      if (montar.includes(guardado)) expect(saida).toContain('biblioteca devolver --todos')
      else expect(saida).not.toContain('biblioteca devolver')
      if (montar.includes(desligadoSkill) || montar.includes(desligadoMcp)) expect(saida).toContain('ligue na janela')
      else expect(saida).not.toContain('ligue na janela')
      expect(saida).toMatch(/\d+ (item|itens)/)
      expect(existsSync(join(c.raiz, 'app-settings.json'))).toBe(true)
      expect(existsSync(c.agente)).toBe(true)
      expect(() => remover({ os: 'linux', c, tudo: true, run: semRun })).toThrow(/Não apaguei nada/)
      expect(existsSync(c.raiz)).toBe(true)
    }
    // Quatro partidas do terminal: no Windows cada uma leva alguns segundos.
  }, 60000)

  it('manifesto ou disabled/mcp.json ilegível também recusa', () => {
    const { home, c } = casa()
    mkdirSync(join(c.raiz, 'biblioteca'), { recursive: true })
    writeFileSync(join(c.raiz, 'biblioteca', 'manifesto.json'), '{"versao":2}')
    const r = comando(home, 'remover', '--tudo')
    expect(r.status).toBe(1)
    expect(r.stdout + r.stderr).toContain('manifesto.json')
    expect(existsSync(c.agente)).toBe(true)
  }, 30000)

  it('sem --tudo, o remover não olha o que foi guardado; sem nenhum item, --tudo apaga a pasta inteira', () => {
    const { c } = casa()
    guardado(c)
    desligadoMcp(c)
    remover({ os: 'linux', c, tudo: false, run: semRun })
    expect(existsSync(join(c.raiz, 'biblioteca', 'manifesto.json'))).toBe(true)
    expect(existsSync(join(c.raiz, 'disabled', 'mcp.json'))).toBe(true)
    const limpa = casa()
    remover({ os: 'linux', c: limpa.c, tudo: true, run: semRun })
    expect(existsSync(limpa.c.raiz)).toBe(false)
  })
})

describe('remover --tudo: outros dados e conector (#124)', () => {
  const semRun = () => ({ status: 0, stdout: '', stderr: '' })
  type C = ReturnType<typeof caminhos>
  const casa = () => {
    const home = tmp()
    const c = caminhos('linux', home)
    mkdirSync(c.agente, { recursive: true })
    return { home, c }
  }

  it('perfis.json, lixeira/ e conta/ com conteúdo recusam e nada some; pasta vazia não conta', () => {
    const montagens: Array<(c: C) => void> = [
      (c) => writeFileSync(join(c.raiz, 'perfis.json'), '{}'),
      (c) => (mkdirSync(join(c.raiz, 'lixeira'), { recursive: true }), writeFileSync(join(c.raiz, 'lixeira', 'x'), '1')),
      (c) => (mkdirSync(join(c.raiz, 'conta'), { recursive: true }), writeFileSync(join(c.raiz, 'conta', 'conta.json'), '{}')),
    ]
    for (const montar of montagens) {
      const { c } = casa()
      montar(c)
      expect(() => remover({ os: 'linux', c, tudo: true, run: semRun })).toThrow(/Também guardam dados seus/)
      expect(existsSync(c.agente)).toBe(true)
    }
    const vazia = casa()
    mkdirSync(join(vazia.c.raiz, 'lixeira'), { recursive: true })
    expect(itensGuardados(vazia.c).outros).toEqual([])
  })

  it('--tudo tira o conector e a skill do roteador das IAs, mesmo com perfil ativo e nada guardado', () => {
    const { home, c } = casa()
    const ctl = criarControlador({ home, projeto: null, env: {}, os: 'linux', catalog: null })
    ctl.garantirRoteador('cursor')
    const mcp = join(home, '.cursor', 'mcp.json')
    expect(JSON.parse(readFileSync(mcp, 'utf8')).mcpServers['specialist-agent']).toBeDefined()
    ctl.biblioteca.definirPerfil('cursor', { ativo: 'dev', antes: [], em: '2026-01-01T00:00:00.000Z' })
    const feito = remover({ os: 'linux', c, tudo: true, run: semRun })
    expect(existsSync(c.raiz)).toBe(false)
    expect(existsSync(mcp) ? JSON.parse(readFileSync(mcp, 'utf8')).mcpServers?.['specialist-agent'] : undefined).toBeUndefined()
    expect(feito.join(' ')).toContain('cursor: tirei')
  })

  it('arquivo ilegível em qualquer IA para tudo antes de tirar o conector de outra', () => {
    const { home, c } = casa()
    const ctl = criarControlador({ home, projeto: null, env: {}, os: 'linux', catalog: null })
    ctl.garantirRoteador('claude')
    ctl.garantirRoteador('cursor')
    const claudeJson = join(home, '.claude.json')
    const antes = existsSync(claudeJson) ? readFileSync(claudeJson, 'utf8') : null
    writeFileSync(join(home, '.cursor', 'mcp.json'), '{ quebrado')
    const manifesto = readFileSync(join(c.raiz, 'biblioteca', 'manifesto.json'), 'utf8')
    expect(() => remover({ os: 'linux', c, tudo: true, run: semRun })).toThrow()
    expect(existsSync(c.raiz)).toBe(true)
    expect(readFileSync(join(c.raiz, 'biblioteca', 'manifesto.json'), 'utf8')).toBe(manifesto)
    if (antes !== null) expect(readFileSync(claudeJson, 'utf8')).toBe(antes)
  })

  it('a recusa só cita o que existe', () => {
    const { c } = casa()
    writeFileSync(join(c.raiz, 'perfis.json'), '{}')
    let msg = ''
    try { remover({ os: 'linux', c, tudo: true, run: semRun }) } catch (e) { msg = (e as Error).message }
    expect(msg).toContain('perfis.json')
    expect(msg).not.toContain('biblioteca devolver')
    expect(msg).not.toContain('ligue na janela')
  })

  it('sem --tudo o conector fica', () => {
    const { home, c } = casa()
    criarControlador({ home, projeto: null, env: {}, os: 'linux', catalog: null }).garantirRoteador('cursor')
    remover({ os: 'linux', c, tudo: false, run: semRun })
    expect(JSON.parse(readFileSync(join(home, '.cursor', 'mcp.json'), 'utf8')).mcpServers['specialist-agent']).toBeDefined()
  })
})

describe('carregador: volta para a anterior e marca a versão ruim', () => {
  const montar = (nova: string, atual: object) => {
    const dir = tmp()
    for (const [v, corpo] of [['3.2.0', "console.log('SUBIU 3.2.0')"], ['3.3.0', nova]]) {
      mkdirSync(join(dir, 'versoes', v, 'dist'), { recursive: true })
      writeFileSync(join(dir, 'versoes', v, 'dist', 'specialist-agent.mjs'), corpo)
    }
    writeFileSync(join(dir, 'iniciar.mjs'), CARREGADOR)
    writeFileSync(join(dir, 'atual.json'), JSON.stringify(atual))
    const rodar = (env: Record<string, string> = {}) => spawnSync(process.execPath, [join(dir, 'iniciar.mjs')], { encoding: 'utf8', env: { ...process.env, SA_PROVA: '', ...env } })
    return { dir, rodar, atual: () => JSON.parse(readFileSync(join(dir, 'atual.json'), 'utf8')) }
  }

  it('exceção ao carregar: volta e anota a ruim', () => {
    const m = montar("throw new Error('quebrou')", { versao: '3.3.0', anterior: '3.2.0', prova: 0 })
    const r = m.rodar()
    expect(r.stdout).toContain('SUBIU 3.2.0')
    expect(m.atual()).toEqual({ versao: '3.2.0', ruins: ['3.3.0'] })
  })

  it('subiu mas nunca confirmou: a segunda partida volta e anota a ruim', () => {
    const m = montar("console.log('SUBIU 3.3.0')", { versao: '3.3.0', anterior: '3.2.0', prova: 0 })
    expect(m.rodar({ SA_PROVA: '1' }).stdout).toContain('SUBIU 3.3.0')
    expect(m.atual().prova).toBe(1)
    // dentro dos 2 minutos, outra passagem (comando, MCP) ainda não condena a versão
    expect(m.rodar().stdout).toContain('SUBIU 3.3.0')
    expect(m.atual().versao).toBe('3.3.0')
    // passados os 2 minutos sem confirmar, a próxima partida volta
    writeFileSync(join(m.dir, 'atual.json'), JSON.stringify({ ...m.atual(), provaEm: Date.now() - 300e3 }))
    const r = m.rodar()
    expect(r.stdout).toContain('SUBIU 3.2.0')
    expect(m.atual()).toEqual({ versao: '3.2.0', ruins: ['3.3.0'] })
  })

  it('passagem que não é o reinício (sem SA_PROVA) não gasta a prova nem marca a versão como ruim', () => {
    const m = montar("console.log('SUBIU 3.3.0')", { versao: '3.3.0', anterior: '3.2.0', prova: 0 })
    m.rodar()
    m.rodar()
    expect(m.rodar().stdout).toContain('SUBIU 3.3.0')
    expect(m.atual()).toEqual({ versao: '3.3.0', anterior: '3.2.0', prova: 0 })
  })

  it('versão sem prova (instalação normal) não volta', () => {
    const m = montar("console.log('SUBIU 3.3.0')", { versao: '3.3.0', anterior: '3.2.0' })
    m.rodar()
    expect(m.rodar().stdout).toContain('SUBIU 3.3.0')
    expect(m.atual()).toEqual({ versao: '3.3.0', anterior: '3.2.0' })
  })
})
