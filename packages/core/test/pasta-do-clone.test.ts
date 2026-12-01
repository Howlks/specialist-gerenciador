// Pasta que já existe no lugar do clone: só é reaproveitada se for um clone do mesmo endereço.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { conferirClone } from '../src/node/clone.ts'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-clone-'))
const URL = 'https://github.com/dono/projeto'

function clone(url: string, comoArquivo = false) {
  const dir = join(tmp(), 'projeto')
  mkdirSync(dir, { recursive: true })
  const config = `[core]\n\trepositoryformatversion = 0\n[remote "origin"]\n\turl = ${url}\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n`
  if (comoArquivo) {
    // Worktree ou submódulo: .git é um arquivo que aponta para a pasta do git.
    const gitdir = join(dir, '..', 'gitdir')
    mkdirSync(gitdir)
    writeFileSync(join(gitdir, 'config'), config)
    writeFileSync(join(dir, '.git'), `gitdir: ${gitdir}\n`)
  } else {
    mkdirSync(join(dir, '.git'))
    writeFileSync(join(dir, '.git', 'config'), config)
  }
  return dir
}

it('clone do mesmo endereço, com ou sem .git, barra no fim, maiúsculas ou por ssh, é o mesmo', () => {
  for (const u of [URL, URL + '.git', URL + '/', 'https://GitHub.com/dono/projeto.git', 'git@github.com:dono/projeto.git']) expect(conferirClone(clone(u), URL), u).toBe('mesmo')
  expect(conferirClone(clone(URL, true), URL + '.git')).toBe('mesmo')
})

it('clone de outro endereço é outro; pasta sem git, sem origin ou com config ilegível é sem-git', () => {
  expect(conferirClone(clone('https://github.com/outro/projeto'), URL)).toBe('outro')
  const solta = join(tmp(), 'solta')
  mkdirSync(solta)
  writeFileSync(join(solta, 'README.md'), 'oi')
  expect(conferirClone(solta, URL)).toBe('sem-git')
  const semOrigin = join(tmp(), 'sem-origin')
  mkdirSync(join(semOrigin, '.git'), { recursive: true })
  writeFileSync(join(semOrigin, '.git', 'config'), '[core]\n\tbare = false\n')
  expect(conferirClone(semOrigin, URL)).toBe('sem-git')
  const semConfig = join(tmp(), 'sem-config')
  mkdirSync(join(semConfig, '.git'), { recursive: true })
  expect(conferirClone(semConfig, URL)).toBe('sem-git')
})
