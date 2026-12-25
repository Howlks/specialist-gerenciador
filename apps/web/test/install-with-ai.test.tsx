// "Instalar na sua IA" (docs/specs/site/install-with-ai.md): the ia field in the saved state, the AI choice, the path per
// AI with the whole text and the seal, and the manager row only with a published agent.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ITEMS, PACKS, type Item } from '@/lib/catalog'
import { buildPublicConfig } from '@/lib/config'
import { STATE_KEY } from '@/lib/storage'
import { _reloadState, changeState, readState } from '@/lib/state'
import { InstallWithAI } from '@/features/app/InstallWithAI'
import { ItemPanel } from '@/features/drawer/ItemDrawer'
import { PackPage } from '@/features/packs/PackPage'
import { isBlocked, securityLevel } from '@/features/security/security'
import { _resetSkillIndex } from '@/features/app/skill-index'
import { SetupGroups } from '@/features/setup/SetupGroups'
import { itemAttributes } from '@specialist-agent/core/filters'
import { WEB_AIS, isOfferable, skillZipFile, webAiName, webPath, type WebAI } from '@specialist-agent/core/web-install'
import { PT, Providers } from './support'

/** The config with the agent published (site/one-click.md R1). */
const WITH_AGENT = buildPublicConfig({ app: { version: '3.2.0', agent: { url: 'https://github.com/HerbertJulio/specialist-agent/releases/download/v3.2.0/specialist-agent-3.2.0.tgz', sha256: 'a'.repeat(64) } } })

// Items picked from the catalog by what the test needs, so a catalog change does not break the test by itself.
const WITH_COMMANDS = ITEMS.filter((m) => webPath('claude', m).kind === 'commands' && securityLevel(m) && !isBlocked(m))
const CMD = WITH_COMMANDS.find((m) => (m.i.c?.length ?? 0) > 1) ?? WITH_COMMANDS[0]!
const CMD2 = WITH_COMMANDS.find((m) => m.id !== CMD.id)!
const NO_PATH = ITEMS.find((m) => m.kind === 'app' && webPath('claude', m).kind === 'none')!
const BUILTIN = ITEMS.find((m) => m.chat === 'builtin')!

const saved = () => JSON.parse(localStorage.getItem(STATE_KEY) || '{}')
const choices = () => within(screen.getByRole('group', { name: 'Escolha a sua IA' })).getAllByRole('button').map((b) => b.textContent)
const manager = <p>manager-row</p>

function renderBox(items: readonly Item[], config = buildPublicConfig({})) {
  return render(
    <Providers config={config}>
      <InstallWithAI items={items} manager={manager} />
    </Providers>,
  )
}

describe('the ia field (R1)', () => {
  it('an invalid saved value reads as empty, and clearState keeps a valid one', () => {
    localStorage.setItem(STATE_KEY, JSON.stringify({ ia: 'some-ai' }))
    _reloadState()
    expect(readState().ia).toBe('')
    for (const ia of WEB_AIS) {
      localStorage.setItem(STATE_KEY, JSON.stringify({ ia }))
      _reloadState()
      expect(readState().ia).toBe(ia)
    }
    localStorage.setItem(STATE_KEY, JSON.stringify({ ia: 7 }))
    _reloadState()
    expect(readState().ia).toBe('')
  })
})

describe('the AI choice (R3, R4)', () => {
  it('with ia empty, it asks for the AI before any path; without an agent there is no gerenciador', () => {
    renderBox([CMD])
    expect(screen.getByRole('heading', { name: 'Instalar na sua IA' })).toBeTruthy()
    expect(choices()).toEqual(WEB_AIS.flatMap((a) => (a === 'gerenciador' ? [] : [webAiName(a)])))
    for (const name of ['Claude Code', 'Claude (chat)', 'ChatGPT', 'Cursor', 'Codex', 'VS Code']) expect(choices()).toContain(name)
    expect(document.querySelector('[data-path]')).toBeNull()
    expect(screen.queryByText('manager-row')).toBeNull()
  })

  it('with a published agent, gerenciador is first, and choosing it shows the manager row', () => {
    renderBox([CMD], WITH_AGENT)
    expect(choices()[0]).toBe('Gerenciador Specialist Agent')
    expect(choices()).toHaveLength(WEB_AIS.length)
    fireEvent.click(screen.getByRole('button', { name: 'Gerenciador Specialist Agent' }))
    expect(screen.getByText('manager-row')).toBeTruthy()
    expect(screen.getByText('Caminho para: Gerenciador Specialist Agent')).toBeTruthy()
  })

  it('a saved gerenciador without a published agent asks again', () => {
    act(() => changeState((e) => ({ ...e, ia: 'gerenciador' })))
    renderBox([CMD])
    expect(screen.getByRole('group', { name: 'Escolha a sua IA' })).toBeTruthy()
    expect(screen.queryByText('manager-row')).toBeNull()
  })

  it('the choice is saved and read again after a reload; "Trocar IA" asks again', () => {
    const first = renderBox([CMD])
    fireEvent.click(screen.getByRole('button', { name: 'Claude Code' }))
    expect(saved().ia).toBe('claude')
    first.unmount()
    _reloadState()
    renderBox([CMD])
    expect(screen.queryByRole('group', { name: 'Escolha a sua IA' })).toBeNull()
    expect(screen.getByText('Caminho para: Claude Code')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Trocar IA' }))
    expect(saved().ia).toBe('')
    expect(screen.getByRole('group', { name: 'Escolha a sua IA' })).toBeTruthy()
  })
})

describe('the path (R4, R6)', () => {
  it('claude: the whole command text, every line in order, before the copy button, with the seal next to it', () => {
    act(() => changeState((e) => ({ ...e, ia: 'claude' })))
    renderBox([CMD])
    const pre = screen.getByLabelText(`Comandos para instalar ${PT.name(CMD)}`)
    expect(pre.textContent).toBe(CMD.i.c!.join('\n'))
    expect(pre.textContent).not.toContain('…')
    const row = pre.closest('li')!
    const copyButton = within(row).getByRole('button', { name: 'Copiar' })
    expect(pre.compareDocumentPosition(copyButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(row).getByText(PT.t(`security.b.${securityLevel(CMD)!}`))).toBeTruthy()
  })

  it('no CSS truncation on the command box', () => {
    const css = readFileSync(join(__dirname, '..', 'src', 'features', 'app', 'InstallWithAI.module.css'), 'utf8')
    const cmd = css.match(/^\.cmd\{([^}]*)\}/m)![1]!
    expect(cmd).toContain('white-space:pre-wrap')
    expect(cmd).toContain('overflow-wrap:anywhere')
    expect(css).not.toMatch(/ellipsis|line-clamp|overflow:hidden|nowrap/)
  })

  it('claude-web: an item with chat builtin is already in Claude, with its seal', () => {
    act(() => changeState((e) => ({ ...e, ia: 'claude-web' })))
    renderBox([BUILTIN])
    const row = screen.getByText('Já vem no Claude').closest('li')!
    expect(row.getAttribute('data-item')).toBe(BUILTIN.id)
    if (securityLevel(BUILTIN)) expect(within(row).getByText(PT.t(`security.b.${securityLevel(BUILTIN)!}`))).toBeTruthy()
  })

  it('codex: a skill shows the terminal command for Codex, never the one of Claude Code', () => {
    const skill = ITEMS.find((m) => m.kind === 'skill' && webPath('codex', m).kind === 'commands' && !isBlocked(m))!
    act(() => changeState((e) => ({ ...e, ia: 'codex' })))
    renderBox([skill])
    expect(screen.getByLabelText(`Comandos para instalar ${PT.name(skill)}`).textContent).toBe(`npx specialist-agent install ${skill.id} --ai codex`)
    expect(document.querySelector('[data-install-with-ai]')!.textContent).not.toMatch(/claude-code|claude mcp/)
  })

  it('chatgpt: a remote connector shows its address with copy and where to add it', () => {
    const remote = ITEMS.find((m) => webPath('chatgpt', m, { packs: PACKS }).kind === 'address')!
    act(() => changeState((e) => ({ ...e, ia: 'chatgpt' })))
    renderBox([remote])
    expect(screen.getByLabelText(`Endereço do conector ${PT.name(remote)}`).textContent).toMatch(/^https:\/\//)
    expect(screen.getByText(PT.t('iwa.addressNote', { x: 'ChatGPT' }))).toBeTruthy()
  })

  it('an item only Claude Code takes falls to "Sem caminho nesta IA" and says so under another AI', () => {
    const noLink = WITH_COMMANDS.find((m) => ['cursor', 'vscode'].every((ia) => webPath(ia as WebAI, m, { packs: PACKS }).kind === 'none' && !itemAttributes(m, { packs: PACKS }).target.includes(ia)))!
    for (const ia of ['cursor', 'vscode'] as const) {
      act(() => changeState((e) => ({ ...e, ia })))
      const r = renderBox([noLink])
      expect(screen.getByText('Sem caminho nesta IA')).toBeTruthy()
      expect(screen.getByText(PT.t('iwa.claudeOnly'))).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'Copiar' })).toBeNull()
      r.unmount()
    }
  })

  it('an item that works with the AI but has no path here says so and links to the author, never "only in Claude Code"', () => {
    act(() => changeState((e) => ({ ...e, ia: 'cursor' })))
    const works = ITEMS.find((m) => m.kind === 'mcp' && securityLevel(m) && !isBlocked(m) && webPath('cursor', m, { packs: PACKS }).kind === 'none' && itemAttributes(m, { packs: PACKS }).target.includes('cursor'))!
    renderBox([works])
    expect(document.body.textContent).toContain('Funciona com o Cursor, mas o site ainda não tem o caminho pronto. Siga o guia do autor:')
    expect(screen.getByRole('link', { name: new RegExp(`^${works.name}`) }).getAttribute('href')).toBe(`https://github.com/${works.repo}`)
    expect(screen.queryByText(PT.t('iwa.claudeOnly'))).toBeNull()
    expect(screen.queryByText(PT.t('iwa.today'))).toBeNull()
  })

  it('GitHub MCP gives the author\'s Docker command and the link, with no token in either', () => {
    const github = ITEMS.find((m) => m.id === 'github-mcp')!
    const run = 'docker run -i --rm -p 127.0.0.1:8085:8085 -e GITHUB_OAUTH_CALLBACK_PORT=8085 ghcr.io/github/github-mcp-server'
    expect(`${github.mcp!.command} ${github.mcp!.args!.join(' ')}`).toBe(run)
    expect(webPath('claude', github, { packs: PACKS })).toMatchObject({ kind: 'commands', commands: [`claude mcp add --scope user github -- ${run}`] })
    for (const ia of ['cursor', 'vscode'] as const) expect(webPath(ia, github, { packs: PACKS }).kind).toBe('link')
    expect(JSON.stringify(github)).not.toMatch(/PERSONAL_ACCESS_TOKEN|YOUR_/)
  })

  it('a list goes item by item, with the items with no path together at the end (R5)', () => {
    act(() => changeState((e) => ({ ...e, ia: 'claude' })))
    renderBox([CMD, NO_PATH, CMD2])
    const box = document.querySelector('[data-install-with-ai]')!
    const order = [...box.querySelectorAll('[data-item]')].map((e) => e.getAttribute('data-item'))
    expect(order).toEqual([CMD.id, CMD2.id, NO_PATH.id])
    const none = box.querySelector('[data-path="none"]')!
    expect(within(none as HTMLElement).getByText(PT.name(NO_PATH))).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Copiar' })).toHaveLength(2)
  })
})

describe('the marketplace row (R4, R11)', () => {
  const OPEN = buildPublicConfig({ app: { marketplaceOpen: true } })
  const FROM_MARKETPLACE = ITEMS.filter((m) => webPath('claude', m, { marketplaceOpen: true, packs: PACKS }).kind === 'marketplace' && securityLevel(m) && !isBlocked(m))
  const [M1, M2] = FROM_MARKETPLACE as [Item, Item]

  it('only true turns it on', () => {
    expect(OPEN.app.marketplaceOpen).toBe(true)
    for (const v of [undefined, 'true', 1, null]) expect(buildPublicConfig({ app: { marketplaceOpen: v } }).app.marketplaceOpen).toBe(false)
  })

  it('on: the marketplace add, whole, then the install line with the seal next to it', () => {
    act(() => changeState((e) => ({ ...e, ia: 'claude' })))
    renderBox([M1], OPEN)
    const add = screen.getByLabelText('Comando para adicionar o marketplace do Specialist Agent')
    expect(add.textContent).toBe('claude plugin marketplace add Howlks/specialist-gerenciador')
    const pre = screen.getByLabelText(`Comandos para instalar ${PT.name(M1)}`)
    expect(pre.textContent).toBe(`claude plugin install ${M1.plugin!.name}@specialist-agent`)
    expect(add.compareDocumentPosition(pre) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(pre.closest('li')!).getByText(PT.t(`security.b.${securityLevel(M1)!}`))).toBeTruthy()
  })

  it('in a list the marketplace add shows once, at the top', () => {
    act(() => changeState((e) => ({ ...e, ia: 'claude' })))
    renderBox([M1, NO_PATH, M2], OPEN)
    expect(document.querySelectorAll('[data-path="marketplace-add"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-path="marketplace"]')).toHaveLength(2)
  })

  it('off: the item falls to its own commands, with no marketplace add', () => {
    act(() => changeState((e) => ({ ...e, ia: 'claude' })))
    renderBox([M1])
    expect(document.querySelector('[data-path="marketplace-add"]')).toBeNull()
    expect(document.querySelector('[data-path="marketplace"]')).toBeNull()
    expect(screen.getByLabelText(`Comandos para instalar ${PT.name(M1)}`).textContent).toBe(M1.i.c!.join('\n'))
  })
})

describe('the Cursor and VS Code links (R4, R13)', () => {
  const LINKED = ITEMS.filter((m) => webPath('cursor', m, { packs: PACKS }).kind === 'link' && securityLevel(m) && !isBlocked(m))
  const L1 = LINKED.find((m) => m.mcp && 'command' in m.mcp && !m.i.c?.some((c) => c.includes('--env')))!
  const AI_NAME = { cursor: 'Cursor', vscode: 'VS Code' } as const
  const linkOf = (ia: 'cursor' | 'vscode', m: Item) => {
    const path = webPath(ia, m, { packs: PACKS })
    return path.kind === 'link' ? path.link : ''
  }

  it('the command and args, then the whole link with copy, then the open button, with the seal next to it', () => {
    const mcp = L1.mcp as { command: string; args: string[] }
    for (const ia of ['cursor', 'vscode'] as const) {
      act(() => changeState((e) => ({ ...e, ia })))
      const r = renderBox([L1])
      const config = screen.getByLabelText(`Comando do conector ${PT.name(L1)}`)
      expect(config.textContent).toBe([mcp.command, ...mcp.args].join(' '))
      const link = screen.getByLabelText(`Link para instalar ${PT.name(L1)}`)
      expect(link.textContent).toBe(linkOf(ia, L1))
      expect(link.textContent).not.toContain('…')
      const open = screen.getByRole('link', { name: `Abrir no ${AI_NAME[ia]}` })
      expect(open.getAttribute('href')).toBe(linkOf(ia, L1))
      expect(config.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(link.compareDocumentPosition(open) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      const row = link.closest('li')!
      expect(within(row).getByRole('button', { name: 'Copiar' })).toBeTruthy()
      expect(within(row).getByText(PT.t(`security.b.${securityLevel(L1)!}`))).toBeTruthy()
      expect(screen.getByText(PT.t('iwa.linkNote', { x: AI_NAME[ia] }))).toBeTruthy()
      r.unmount()
    }
  })

  it('the switches the catalog sets show before the command and go in the link', () => {
    act(() => changeState((e) => ({ ...e, ia: 'vscode' })))
    const m: Item = { ...L1, i: { t: 'cmd', c: ['claude mcp add --env A=0 --scope user x -- npx -y x@1.2.3'] }, mcp: { command: 'npx', args: ['-y', 'x@1.2.3'] } }
    renderBox([m])
    expect(screen.getByLabelText(`Comando do conector ${PT.name(m)}`).textContent).toBe('A=0 npx -y x@1.2.3')
    expect(decodeURIComponent(linkOf('vscode', m))).toContain('"env":{"A":"0"}')
    expect(screen.getByRole('link', { name: 'Abrir no VS Code' }).getAttribute('href')).toBe(linkOf('vscode', m))
  })

  it('a url field shows the address', () => {
    act(() => changeState((e) => ({ ...e, ia: 'vscode' })))
    const remote: Item = { ...L1, mcp: { url: 'https://mcp.example.com/mcp' } }
    renderBox([remote])
    expect(screen.getByLabelText(`Endereço do conector ${PT.name(remote)}`).textContent).toBe('https://mcp.example.com/mcp')
    expect(screen.getByRole('link', { name: 'Abrir no VS Code' }).getAttribute('href')).toBe(linkOf('vscode', remote))
  })
})

describe('the skill .zip files in the Claude chat (R4, R6, R16)', () => {
  const ZIP_ITEM = ITEMS.find((m) => m.env.includes('chat') && m.chat !== 'builtin' && isOfferable(m, PACKS) && securityLevel(m) && !isBlocked(m))!
  const commit = ZIP_ITEM.security!.commit!
  const entry = (skill: string) => ({ id: ZIP_ITEM.id, skill, file: skillZipFile(ZIP_ITEM.id, skill, commit), bytes: 1234, license: 'MIT' })
  const INDEX = { version: 1, skills: [entry('a-skill-with-a-rather-long-folder-name'), entry('b')] }
  const serve = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body }))

  beforeEach(() => _resetSkillIndex())
  afterEach(() => vi.unstubAllGlobals())

  it('without /skills/index.json there is no .zip', async () => {
    for (const fetcher of [serve(null, false), vi.fn(async () => Promise.reject(new TypeError('offline')))]) {
      _resetSkillIndex()
      vi.stubGlobal('fetch', fetcher)
      act(() => changeState((e) => ({ ...e, ia: 'claude-web' })))
      const r = renderBox([ZIP_ITEM])
      await act(async () => {})
      expect(fetcher).toHaveBeenCalledWith('/skills/index.json')
      expect(document.querySelector('[data-path="zip"]')).toBeNull()
      expect(screen.getByText('Sem caminho nesta IA')).toBeTruthy()
      r.unmount()
    }
  })

  it('My setup offers the same files with the seal, and without the index says how to make the .zip (site/my-setup.md R3)', async () => {
    vi.stubGlobal('fetch', serve(INDEX))
    const r = render(<Providers><SetupGroups list={[ZIP_ITEM]} reason={{}} /></Providers>)
    for (const e of INDEX.skills) {
      const link = await screen.findByRole('link', { name: `Baixar ${e.file.slice(e.file.lastIndexOf('/') + 1)}` })
      expect(link.getAttribute('href')).toBe(`/${e.file}`)
      expect(link.parentElement!.textContent).toContain(PT.t(`security.b.${securityLevel(ZIP_ITEM)!}`))
    }
    expect(document.body.textContent).not.toContain('compacte em .zip')
    r.unmount()
    _resetSkillIndex()
    vi.stubGlobal('fetch', serve(null, false))
    render(<Providers><SetupGroups list={[ZIP_ITEM]} reason={{}} /></Providers>)
    await act(async () => {})
    expect(document.body.textContent).toContain('compacte em .zip')
    expect(screen.queryByRole('link', { name: /^Baixar / })).toBeNull()
  })

  it('each whole file name before its download button, the seal next to it, and the upload steps once', async () => {
    vi.stubGlobal('fetch', serve(INDEX))
    act(() => changeState((e) => ({ ...e, ia: 'claude-web' })))
    renderBox([ZIP_ITEM])
    await screen.findAllByText(/\.zip$/)
    const names = [...document.querySelectorAll('[data-path="zip"]')]
    expect(names.map((n) => n.textContent)).toEqual(INDEX.skills.map((s) => s.file.slice(s.file.lastIndexOf('/') + 1)))
    for (const [n, s] of INDEX.skills.entries()) {
      const name = names[n]!.textContent!
      expect(name).not.toContain('…')
      const link = screen.getByRole('link', { name: `Baixar ${name}` })
      expect(link.getAttribute('href')).toBe(`/${s.file}`)
      expect(link.getAttribute('download')).toBe(name)
      expect(names[n]!.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
    const row = names[0]!.closest('li[data-item]')!
    expect(row.getAttribute('data-item')).toBe(ZIP_ITEM.id)
    expect(within(row as HTMLElement).getByText(PT.t(`security.b.${securityLevel(ZIP_ITEM)!}`))).toBeTruthy()
    expect(document.querySelectorAll('[data-steps="zip"]')).toHaveLength(1)
    expect(screen.getByText(PT.t('iwa.zipStep2'))).toBeTruthy()
    expect(PT.t('iwa.zipStep2')).toContain('Personalizar > Skills')
  })

  it('another AI does not read the index', async () => {
    const fetcher = serve(INDEX)
    vi.stubGlobal('fetch', fetcher)
    act(() => changeState((e) => ({ ...e, ia: 'claude' })))
    renderBox([ZIP_ITEM])
    await act(async () => {})
    expect(fetcher).not.toHaveBeenCalled()
    expect(document.querySelector('[data-path="zip"]')).toBeNull()
  })
})

describe('the install tab', () => {
  it('the script of a skill, plugin or connector installs in Claude Code, so it hides under another AI; an app keeps it', () => {
    const app = ITEMS.find((m) => m.kind === 'app')!
    const tab = (m: Item) => render(<Providers><ItemPanel item={m} tab="install" idPrefix="t-" panelId="p" /></Providers>)
    for (const [ia, m, shown] of [['', CMD, true], ['claude', CMD, true], ['codex', CMD, false], ['chatgpt', CMD, false], ['codex', app, true]] as const) {
      act(() => changeState((e) => ({ ...e, ia })))
      const r = tab(m)
      expect(!!screen.queryByText(PT.t('dr.script')), `ia ${ia}, ${m.id}`).toBe(shown)
      r.unmount()
    }
  })
})

describe('the pack page', () => {
  it('with the agent and gerenciador, the one-click links live in "Instalar na sua IA"; with claude, no specialist-agent:// button', () => {
    act(() => changeState((e) => ({ ...e, ia: 'gerenciador' })))
    const r = render(<Providers config={WITH_AGENT}><PackPage id="agencia" /></Providers>)
    const box = () => screen.getByRole('region', { name: 'Instalar na sua IA' })
    expect(within(box()).getByRole('button', { name: /Instalar com um clique/ })).toBeTruthy()
    r.unmount()
    act(() => changeState((e) => ({ ...e, ia: 'claude' })))
    render(<Providers config={WITH_AGENT}><PackPage id="agencia" /></Providers>)
    expect(screen.queryByRole('button', { name: /Instalar com um clique/ })).toBeNull()
    expect(within(box()).getByText('Caminho para: Claude Code')).toBeTruthy()
  })
})
