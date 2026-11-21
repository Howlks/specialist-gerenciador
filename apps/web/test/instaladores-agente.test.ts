// Os instaladores do agente (public/instalar.sh e instalar.ps1): o que eles não podem fazer.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ler = (n: string) => readFileSync(join(__dirname, '..', 'public', n), 'utf8')

describe('instalar.sh', () => {
  const sh = ler('instalar.sh')
  it('extrai o Node ao lado e só troca depois de ele rodar (tar interrompido não deixa Node quebrado)', () => {
    expect(sh).not.toMatch(/tar -xzf "\$TMP\/\$ARQUIVO" -C "\$RAIZ\/node"/)
    expect(sh).toContain('-C "$NOVO_NODE"')
    expect(sh.indexOf('"$NOVO_NODE/bin/node" -v')).toBeLessThan(sh.indexOf('mv "$NOVO_NODE" "$RAIZ/node"'))
    expect(sh).toMatch(/\[ -x "\$RAIZ\/node\/bin\/node" \] && "\$RAIZ\/node\/bin\/node" -v/)
    expect(sh).toContain('"$NOVO_NODE" "$NOVO_PKG"')
  })
  it('recusa o Node glibc no Alpine e não usa o --https-only do wget', () => {
    expect(sh).toContain('/etc/alpine-release')
    expect(sh).toContain('musl')
    expect(sh).not.toContain('--https-only')
  })
  it('desliga o agente antes de trocar a pasta da versão', () => {
    expect(sh.indexOf('agente parar')).toBeGreaterThan(sh.indexOf('mv "$TMP/pkg/package" "$NOVO_PKG"'))
    expect(sh.indexOf('agente parar')).toBeLessThan(sh.indexOf('mv "$NOVO_PKG" "$DESTINO"'))
  })
  it('INT e TERM saem (não seguem para o próximo comando) e a limpeza é só no EXIT', () => {
    expect(sh).toContain('trap limpar EXIT')
    expect(sh).toContain("trap 'exit 130' INT")
    expect(sh).toContain("trap 'exit 143' TERM")
    expect(sh).not.toMatch(/trap [^\n]*EXIT INT/)
  })
  it('troca a versão em uso por renomeação, sem apagar antes', () => {
    expect(sh.indexOf('mv "$DESTINO" "$VELHO_PKG"')).toBeLessThan(sh.indexOf('mv "$NOVO_PKG" "$DESTINO"'))
    expect(sh.indexOf('mv "$NOVO_PKG" "$DESTINO"')).toBeLessThan(sh.lastIndexOf('rm -rf "$VELHO_PKG"'))
    expect(sh.indexOf('mv "$RAIZ/node" "$VELHO_NODE"')).toBeLessThan(sh.indexOf('mv "$NOVO_NODE" "$RAIZ/node"'))
  })
  it('um sinal durante a troca devolve a versão em uso (execução real do trap e da limpeza)', () => {
    const ini = sh.indexOf('VELHO_NODE=')
    const fim = sh.indexOf("trap 'exit 143' TERM") + "trap 'exit 143' TERM".length
    const dir = mkdtempSync(join(tmpdir(), 'sa-trap-'))
    try {
      const raiz = join(dir, 'raiz')
      mkdirSync(join(raiz, 'agente', 'versoes', '1.0.0'), { recursive: true })
      writeFileSync(join(raiz, 'agente', 'versoes', '1.0.0', 'marca'), 'x')
      const script = [
        'RAIZ="$1"; TMP="$1/tmp"; NOVO_NODE="$1/nn"; NOVO_PKG="$RAIZ/agente/versoes/.novo.$$"',
        sh.slice(ini, fim),
        'DESTINO="$RAIZ/agente/versoes/1.0.0"',
        'mkdir -p "$NOVO_PKG"',
        'mv "$DESTINO" "$VELHO_PKG"',
        'kill -INT $$',
        'sleep 0.2',
        'echo SEGUIU > "$1/seguiu"',
      ].join('\n')
      const r = spawnSync('sh', ['-c', script, 'sh', raiz], { encoding: 'utf8' })
      if (r.error) return // sem sh nesta máquina
      expect(existsSync(join(raiz, 'seguiu'))).toBe(false)
      expect(existsSync(join(raiz, 'agente', 'versoes', '1.0.0', 'marca'))).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('instalar.ps1', () => {
  const ps = ler('instalar.ps1')
  it('desliga o agente e para com erro se a pasta velha não saiu', () => {
    expect(ps).toContain('agente parar')
    expect(ps.indexOf('agente parar')).toBeLessThan(ps.indexOf('Move-Item -LiteralPath (Join-Path $pkg'))
    expect(ps.indexOf('Remove-Item -LiteralPath $destino')).toBeGreaterThan(ps.indexOf('Move-Item -LiteralPath (Join-Path $pkg'))
    expect(ps.indexOf('Rename-Item -LiteralPath $destino')).toBeLessThan(ps.indexOf('Move-Item -LiteralPath (Join-Path $pkg'))
    expect(ps).toContain('Rename-Item -LiteralPath $velho')
    expect([...ps].every((c) => c.charCodeAt(0) < 128)).toBe(true)
  })
})
