// specialist-agent app [--baixar]: abre o app gerenciador ou baixa e abre o instalador.
import { spawn } from 'node:child_process'
import { chmodSync, mkdirSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { currentOS, OS_NAMES } from '@specialist-agent/core/hardware'
import type { OS } from '@specialist-agent/core/types'
import type { Flags } from '../args.ts'
import { baixar, downloadDir, FEED_URL, findInstalledApp, hashEsperado, instaladorPara, lerFeed, linkLoja, RELEASES_URL } from '../app/manager.ts'
import { BRAND, c, fail, say, tilde, wrap } from '../ui.ts'

/** Abre um arquivo ou app sem prender o terminal. Devolve false se não deu. */
function abrir(caminho: string, os: OS, comoApp: boolean): boolean {
  try {
    if (os === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return false
    const p =
      os === 'mac'
        ? spawn('open', comoApp ? ['-a', caminho] : [caminho], { detached: true, stdio: 'ignore' })
        : spawn(caminho, [], { detached: true, stdio: 'ignore', windowsHide: false })
    p.on('error', () => undefined)
    p.unref()
    return true
  } catch {
    return false
  }
}

/** Abre a página do app na Microsoft Store pelo link ms-windows-store://. */
function abrirLoja(url: string): boolean {
  try {
    const p = spawn('cmd', ['/d', '/c', 'start', '""', url], { detached: true, stdio: 'ignore', windowsHide: true })
    p.on('error', () => undefined)
    p.unref()
    return true
  } catch {
    return false
  }
}

const DICA: Record<OS, string> = {
  win: 'Se o Windows mostrar "O Windows protegeu o computador", clique em Mais informações e em Executar assim mesmo.',
  mac: 'Arraste o Specialist Agent para Aplicativos. Se o Mac avisar que não conseguiu verificar o app, abra Ajustes do Sistema, Privacidade e Segurança, e clique em Abrir Mesmo Assim.',
  linux: 'O AppImage é o próprio app: ele já fica pronto em ~/Applications.',
}

function mostrarProgresso(feito: number, total: number) {
  if (!process.stdout.isTTY || !total) return
  const pct = Math.floor((feito / total) * 100)
  process.stdout.write(`\r  Baixando... ${pct}% (${Math.round(feito / 1048576)} de ${Math.round(total / 1048576)} MB)`)
}

export async function cmdApp(flags: Flags, env: Record<string, string | undefined> = process.env): Promise<number> {
  const os = currentOS(process.platform)
  const home = homedir()
  if (!flags.baixar) {
    const instalado = findInstalledApp(os, env, home)
    if (instalado) {
      say(`  Abrindo o ${BRAND}...`)
      if (abrir(instalado, os, true)) return 0
      say(`  Não consegui abrir sozinho. O app está em ${tilde(instalado)}`)
      return 0
    }
  }
  let feed
  try {
    feed = await lerFeed(env.SPECIALIST_APP_FEED || FEED_URL)
  } catch (err) {
    fail(`  Não consegui consultar a versão do app (${err instanceof Error ? err.message : String(err)}).`)
    say(`  Baixe direto em ${RELEASES_URL}`)
    return 1
  }
  if (os === 'win' && feed.lojaWindows && !flags.baixar) {
    const loja = linkLoja(feed.lojaWindows)
    say(`  Abrindo o ${BRAND} na Microsoft Store...`)
    if (!abrirLoja(loja.app)) say(`  Abra no navegador: ${loja.web}`)
    return 0
  }
  const url = instaladorPara(feed, os, process.arch)
  if (!url) {
    fail(`  Não achei o instalador do app para ${OS_NAMES[os]}.`)
    say(`  Veja as versões publicadas em ${RELEASES_URL}`)
    return 1
  }
  const pasta = downloadDir(os, home, tmpdir())
  mkdirSync(pasta, { recursive: true })
  const destino = join(pasta, decodeURIComponent(new URL(url).pathname.split('/').pop() || 'specialist-agent'))
  say()
  say(`  ${c.bold(`${BRAND} ${feed.versao}`)} ${c.dim(`· ${OS_NAMES[os]}`)}`)
  const esperado = await hashEsperado(url, os)
  let baixado
  try {
    baixado = await baixar(url, destino, { progresso: mostrarProgresso })
  } catch (err) {
    if (process.stdout.isTTY) process.stdout.write('\n')
    fail(`  O download falhou: ${err instanceof Error ? err.message : String(err)}.`)
    say(`  Tente de novo ou baixe em ${RELEASES_URL}`)
    return 1
  }
  if (process.stdout.isTTY) process.stdout.write('\n')
  if (esperado && esperado !== baixado.sha512) {
    rmSync(destino, { force: true })
    fail('  O arquivo baixado não confere com o publicado. Apaguei e não abri nada. Tente de novo mais tarde.')
    return 1
  }
  say(c.green(`  ✓ Baixado em ${tilde(destino)}`) + c.dim(esperado ? ' · conferido (sha512)' : ''))
  if (os === 'linux') chmodSync(destino, 0o755)
  if (flags.baixar) return 0
  say(c.dim(wrap(DICA[os], 2)))
  if (!abrir(destino, os, false)) say(`  Abra o arquivo quando quiser: ${tilde(destino)}`)
  return 0
}
