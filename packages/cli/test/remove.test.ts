// specialist-agent remove for the AIs other than Claude Code (manager/manage-cursor-and-codex.md R6, R9): the real terminal with a
// fake home folder. Claude Code and --undo are in installed-in-terminal.test.ts.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createFakeHome, snapshot, write } from '../../core/test/fake-home.ts'

const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')

function run(f: ReturnType<typeof createFakeHome>, input: string, ...args: string[]) {
  const env = { ...process.env, NO_COLOR: '1', SA_LANG: 'pt', HOME: f.home, USERPROFILE: f.home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', SPECIALIST_CATALOG_URL: '' }
  const p = spawnSync(process.execPath, [MAIN, ...args], { encoding: 'utf8', env, cwd: f.project, input, timeout: 60000 })
  return { code: p.status, out: p.stdout, err: p.stderr }
}

describe('remove', { timeout: 120000 }, () => {
  it('--dry-run and an answer other than yes show what leaves and change nothing', () => {
    const f = createFakeHome()
    const before = snapshot(f.home)
    const dry = run(f, '', 'remove', 'figma', 'codex-data', '--dry-run')
    expect(dry.code).toBe(0)
    // The lines wrap at the terminal width: compare with the spaces joined.
    const flat = dry.out.replace(/\s+/g, ' ')
    // Before the question only the copy's folder is certain: the library names the file when it writes it.
    expect(flat).toMatch(/figma \(conector do Cursor\): cópia da configuração na pasta ~[\\/]\.specialist-agent[\\/]removed[\\/]cursor[\\/]mcp /)
    expect(flat).not.toMatch(/figma-\d{8}-\d{6}\.json/)
    // Cursor reads ~/.agents/skills too: the line says it loses the skill as well.
    expect(flat).toMatch(/codex-data \(skill do Codex; sai também do Cursor, que lê a mesma pasta\): a pasta vai para ~[\\/]\.specialist-agent[\\/]trash[\\/]\d{8}-\d{6}-codex-codex-data/)
    expect(dry.out).toContain('Simulação: nada foi removido.')
    const no = run(f, 'n\n', 'remove', 'figma')
    expect(no.code).toBe(0)
    expect(no.out).toContain('Cancelado. Nada foi removido.')
    // No terminal and nothing piped in: nobody said no, so it is an error and names --yes.
    for (const args of [['remove', 'figma'], ['install', 'emil'], ['project', '--write']]) {
      const nobody = run(f, '', ...args)
      expect([args[0], nobody.code]).toEqual([args[0], 1])
      expect(nobody.err).toContain('Sem terminal para perguntar: rode de novo com --yes.')
    }
    expect(snapshot(f.home)).toEqual(before)
  })

  it('--yes removes a Cursor connector, a Codex connector and a Codex skill, and leaves Claude Code alone', () => {
    const f = createFakeHome()
    const claude = snapshot(f.home, (rel) => !/^\.claude/.test(rel))
    const r = run(f, '', 'remove', 'figma', 'codex:mcp:blender', 'codex-data', '--yes')
    expect(r.code).toBe(0)
    expect(r.out).toContain('Vale numa sessão nova do Cursor e do Codex.')
    expect(r.out.replace(/\s+/g, ' ')).toMatch(/✓ figma: cópia em ~[\\/]\.specialist-agent[\\/]removed[\\/]cursor[\\/]mcp[\\/]figma-\d{8}-\d{6}\.json/)
    expect(JSON.parse(readFileSync(join(f.home, '.cursor', 'mcp.json'), 'utf8'))).toEqual({ mcpServers: {} })
    expect(readFileSync(join(f.home, '.codex', 'config.toml'), 'utf8')).not.toContain('blender')
    expect(readdirSync(join(f.home, '.specialist-agent', 'removed', 'cursor', 'mcp'))).toEqual([expect.stringMatching(/^figma-\d{8}-\d{6}\.json$/)])
    expect(readdirSync(join(f.home, '.specialist-agent', 'removed', 'codex', 'mcp'))).toEqual([expect.stringMatching(/^blender-\d{8}-\d{6}\.json$/)])
    expect(existsSync(join(f.home, '.agents', 'skills', 'codex-data'))).toBe(false)
    expect(readdirSync(join(f.home, '.specialist-agent', 'trash'))).toEqual([expect.stringMatching(/^\d{8}-\d{6}-codex-codex-data$/)])
    expect(snapshot(f.home, (rel) => !/^\.claude/.test(rel))).toEqual(claude)
    expect(existsSync(join(f.home, '.specialist-agent', 'disabled'))).toBe(false)
  })

  it('a target that is missing, ambiguous, stored, not manageable or from Claude Code exits with 1 and nothing changes', () => {
    const f = createFakeHome()
    write(join(f.home, '.cursor', 'mcp.json'), { mcpServers: { figma: { url: 'https://mcp.figma.com/mcp' }, blender: { command: 'uvx', args: ['blender-mcp'] } } })
    // The window ids work in the library too: store a Codex skill by its id, with --ai codex.
    expect(run(f, '', 'library', 'store', 'codex:skill:codex-data', '--ai', 'codex').code).toBe(0)
    expect(existsSync(join(f.home, '.agents', 'skills', 'codex-data'))).toBe(false)
    const before = snapshot(f.home)
    const cases: [string[], RegExp][] = [
      [['nada'], /Não achei nada/],
      [['figma', 'nada'], /Não achei nada/],
      [['claude:skill:nada'], /Não achei claude:skill:nada/],
      [['figma', '--ai', 'claude'], /Não achei figma/],
      [['blender'], /é mais de um item: cursor:mcp:blender, codex:mcp:blender/],
      [['codex-data'], /está guardado na biblioteca: devolva antes/],
      [['cursor:skill:remotion-video'], /não pode ser removido \(/],
      [['specialist-agent', '--ai', 'codex'], /não pode ser removido|conector do próprio Specialist Agent/],
    ]
    for (const [args, message] of cases) {
      const r = run(f, '', 'remove', ...args, '--yes')
      expect(r.code, args.join(' ')).toBe(1)
      expect(r.err, args.join(' ')).toMatch(message)
      expect(r.out + r.err, args.join(' ')).toContain('Nada foi removido.')
    }
    expect(snapshot(f.home)).toEqual(before)
    expect(run(f, '', 'library', 'return', 'codex:skill:codex-data', '--ai', 'codex').code).toBe(0)
    expect(existsSync(join(f.home, '.agents', 'skills', 'codex-data', 'SKILL.md'))).toBe(true)
  })

  it('--ai cursor removes a skill in ~/.agents/skills (where install --ai cursor puts it) and names both AIs', () => {
    const f = createFakeHome()
    const r = run(f, '', 'remove', 'codex-data', '--ai', 'cursor', '--yes')
    expect(r.code).toBe(0)
    expect(existsSync(join(f.home, '.agents', 'skills', 'codex-data'))).toBe(false)
    expect(r.out).toContain('Vale numa sessão nova do Cursor e do Codex.')
  })

  it('no target is a usage error', () => {
    const f = createFakeHome()
    const r = run(f, '', 'remove')
    expect(r.code).toBe(1)
    expect(r.err).toContain('Diga o que remover')
  })
})
