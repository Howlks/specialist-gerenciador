// The backup's secret detector and the copies each computer keeps (manager/drive-backup-and-export.md R4 to R7, R10).
import { describe, expect, it } from 'vitest'
import { KEEP_COPIES, MAX_BACKUP_BYTES, copiesToPrune, type BackupCopyInfo } from '../src/backup/copies.ts'
import { cleanConnector, cleanStrings, expandConnector, fromTilde, hasSecret, isSecretFileName, toTilde } from '../src/backup/secrets.ts'

describe('isSecretFileName', () => {
  it('names secret files, at any depth, and leaves the example ones', () => {
    for (const f of ['.env', 'a/b/.env', '.env.local', '.ENV.production', 'certs/server.pem', 'x.key', 'c.p12', 'c.pfx', 'id_rsa', '.ssh/id_rsa.pub', 'id_ed25519'])
      expect(isSecretFileName(f), f).toBe(true)
    for (const f of ['.env.example', '.env.sample', 'a/.env.template', 'SKILL.md', 'keys.md', 'monkey.ts', 'env.ts', 'rules/timing.md'])
      expect(isSecretFileName(f), f).toBe(false)
  })
})

describe('hasSecret', () => {
  it('finds the library key formats, a private key block and a long Bearer credential', () => {
    expect(hasSecret(`token: ghp_${'a'.repeat(36)}`)).toBe(true)
    expect(hasSecret(`OPENAI=sk-${'b'.repeat(30)}`)).toBe(true)
    expect(hasSecret('-----BEGIN OPENSSH PRIVATE KEY-----\nabc')).toBe(true)
    expect(hasSecret(`Authorization: Bearer ${'c'.repeat(24)}`)).toBe(true)
    expect(hasSecret('Use the API key from the settings page. Bearer tokens are short.')).toBe(false)
  })
})

describe('toTilde', () => {
  it('replaces the home folder with ~, with either separator, any case and inside JSON', () => {
    expect(toTilde('read C:\\Users\\Ana\\notes.md', 'C:\\Users\\Ana')).toBe('read ~\\notes.md')
    expect(toTilde('read c:/users/ana/notes.md', 'C:\\Users\\Ana')).toBe('read ~/notes.md')
    expect(toTilde('{"p":"C:\\\\Users\\\\Ana\\\\x"}', 'C:\\Users\\Ana')).toBe('{"p":"~\\\\x"}')
    expect(toTilde('cd /home/ana && ls /home/ana', '/home/ana')).toBe('cd ~ && ls ~')
    // Another user whose name starts the same stays.
    expect(toTilde('/home/anabela/x', '/home/ana')).toBe('/home/anabela/x')
    expect(toTilde('/home/ana_b /home/ana-b /home/ana2 /home/anaé', '/home/ana')).toBe('/home/ana_b /home/ana-b /home/ana2 /home/anaé')
  })

  it('takes the home folder out whatever punctuation follows it', () => {
    expect(toTilde('em C:\\Users\\Ana, veja', 'C:\\Users\\Ana')).toBe('em ~, veja')
    expect(toTilde('fica em C:\\Users\\Ana.', 'C:\\Users\\Ana')).toBe('fica em ~.')
    expect(toTilde('PATH=/home/ana:/bin', '/home/ana')).toBe('PATH=~:/bin')
    expect(toTilde('[/home/ana] {/home/ana} (/home/ana) `/home/ana`', '/home/ana')).toBe('[~] {~} (~) `~`')
    expect(toTilde('a;/home/ana;b', '/home/ana')).toBe('a;~;b')
  })

  it('finds a Windows home in its Git Bash and WSL forms', () => {
    expect(toTilde('cd /c/Users/Ana/projects', 'C:\\Users\\Ana')).toBe('cd ~/projects')
    expect(toTilde('cd /mnt/c/Users/Ana/projects', 'C:\\Users\\Ana')).toBe('cd ~/projects')
    expect(toTilde('ls /C/users/ana', 'C:\\Users\\Ana')).toBe('ls ~')
    // Another drive or another user stays.
    expect(toTilde('/d/Users/Ana /c/Users/Anabela /etc/Users/Ana', 'C:\\Users\\Ana')).toBe('/d/Users/Ana /c/Users/Anabela /etc/Users/Ana')
  })
})

describe('fromTilde and expandConnector', () => {
  it('a ~ at the start of a text or after = becomes the receiving home folder', () => {
    expect(fromTilde('~/projects', '/home/bia')).toBe('/home/bia/projects')
    expect(fromTilde('~', 'C:\\Users\\Bia')).toBe('C:\\Users\\Bia')
    expect(fromTilde('--root=~/x', '/home/bia')).toBe('--root=/home/bia/x')
    expect(fromTilde('~bia/x a~/b ~~/c', '/home/bia')).toBe('~bia/x a~/b ~~/c')
  })

  it('expands every text of a connector, keys untouched', () => {
    const out = expandConnector({ command: '~/bin/server', args: ['-y', '~/projects'], env: { '~/k': '~' }, n: 1 }, '/home/bia')
    expect(out).toEqual({ command: '/home/bia/bin/server', args: ['-y', '/home/bia/projects'], env: { '~/k': '/home/bia' }, n: 1 })
  })
})

describe('cleanConnector', () => {
  it('empties every env and header value, keeps variable references and masks a key in the arguments', () => {
    const home = '/home/ana'
    const r = cleanConnector(
      {
        type: 'stdio',
        command: 'npx',
        args: ['-y', 'gh-mcp', `--token=ghp_${'z'.repeat(36)}`, '/home/ana/projects'],
        env: { GITHUB_TOKEN: 'abc123', LOG_LEVEL: 'debug', FROM_VAR: '${GH}', EMPTY: '' },
        headers: { Authorization: 'Bearer xyz' },
      },
      home,
    )
    expect(r.value.env).toEqual({ GITHUB_TOKEN: '', LOG_LEVEL: '', FROM_VAR: '${GH}', EMPTY: '' })
    expect(r.value.headers).toEqual({ Authorization: '' })
    expect(r.value.args).toEqual(['-y', 'gh-mcp', '--token=***', '~/projects'])
    expect(r.value.command).toBe('npx')
    expect(r.fields).toEqual(['args', 'env.GITHUB_TOKEN', 'env.LOG_LEVEL', 'headers.Authorization'])
    expect(JSON.stringify(r.value)).not.toMatch(/abc123|debug|xyz|ghp_|\/home\/ana/)
  })

  it('masks a value only its name tells is secret: an option in its own argument, a header argument, a nested field', () => {
    const r = cleanConnector({ command: 'npx', args: ['x', '--token', 'abc', '--header', 'X-Api-Key: def', '--port', '8080', '--api-key', '${KEY}'], url: 'https://h/mcp', oauth: { clientId: 'id', clientSecret: 'ghi' } }, '/home/ana')
    expect(r.value).toEqual({ command: 'npx', args: ['x', '--token', '***', '--header', 'X-Api-Key: ***', '--port', '8080', '--api-key', '${KEY}'], url: 'https://h/mcp', oauth: { clientId: 'id', clientSecret: '' } })
    expect(r.fields).toEqual(['args', 'oauth.clientSecret'])
  })

  it('masks an option and its value inside a command that is one list, as in the arguments', () => {
    const r = cleanConnector({ type: 'local', command: ['npx', '-y', 'x', '--token', 'abc', '--key=def', '--port', '8080'] }, '/home/ana')
    expect(r.value.command).toEqual(['npx', '-y', 'x', '--token', '***', '--key=***', '--port', '8080'])
    expect(r.fields).toEqual(['command'])
  })

  it('empties a value of any object, whatever its key is called: a value no name or format tells is secret', () => {
    const r = cleanConnector({ type: 'local', command: ['npx', 'x'], environment: { PIN: '48213', DB: 'postgres://u:pw@host/db', REF: '${DB}', N: 48213 }, requestInit: { headers: { 'X-Id': 'plain-value' } }, inputs: [{ id: 'q', default: 'plain-value' }], auth: { user: 'ana', pass: 'plain-value', scope: 'read' }, someNextKey: { list: ['plain-value'], on: true }, enabled: true, timeout: 5000 }, '/home/ana')
    expect(r.value).toEqual({ type: 'local', command: ['npx', 'x'], environment: { PIN: '', DB: '', REF: '${DB}', N: '' }, requestInit: { headers: { 'X-Id': '' } }, inputs: [{ id: '', default: '' }], auth: { user: '', pass: '', scope: 'read' }, someNextKey: { list: [''], on: true }, enabled: true, timeout: 5000 })
    expect(r.fields).toEqual(['environment.PIN', 'environment.DB', 'environment.N', 'requestInit.headers.X-Id', 'inputs.0.id', 'inputs.0.default', 'auth.user', 'auth.pass', 'someNextKey.list'])
  })

  it('a connector with nothing secret comes out the same, with no field', () => {
    const r = cleanConnector({ url: 'https://mcp.figma.com/mcp' }, '/home/ana')
    expect(r).toEqual({ value: { url: 'https://mcp.figma.com/mcp' }, fields: [] })
  })
})

describe('cleanStrings', () => {
  it('masks secrets and the home folder in every text of a record, keys untouched', () => {
    const out = cleanStrings({ descricao: `npx x --api-key sk-${'q'.repeat(30)} /home/ana/y`, tags: ['a'], n: 3 }, '/home/ana')
    expect(out).toEqual({ descricao: 'npx x --api-key *** ~/y', tags: ['a'], n: 3 })
  })
})

describe('copiesToPrune', () => {
  const copy = (id: string, device: string, day: number): BackupCopyInfo => ({ id, device, computer: device, at: `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`, size: 1 })
  it('keeps the 5 newest copies of this computer and never returns another computer’s', () => {
    const copies = [...[1, 2, 3, 4, 5, 6, 7].map((d) => copy(`a${d}`, 'pc-a', d)), ...[1, 2, 3, 4, 5, 6, 7, 8].map((d) => copy(`b${d}`, 'pc-b', d))]
    expect(KEEP_COPIES).toBe(5)
    expect(copiesToPrune(copies, 'pc-a').map((c) => c.id)).toEqual(['a2', 'a1'])
    expect(copiesToPrune(copies, 'pc-b').map((c) => c.id)).toEqual(['b3', 'b2', 'b1'])
    expect(copiesToPrune(copies, 'pc-c')).toEqual([])
    expect(MAX_BACKUP_BYTES).toBe(20_971_520)
  })
})
