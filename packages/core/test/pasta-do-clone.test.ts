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
    // Submódulo: .git é um arquivo que aponta para a pasta do git, que tem o config dele.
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

it('worktree (git worktree add) lê o config da pasta comum do git', () => {
  // Como o git monta: o .git do worktree aponta para .git/worktrees/<nome>, que não tem config, e o
  // arquivo commondir dessa pasta leva à pasta comum, onde fica o config com o origin.
  const raiz = join(tmp(), 'pasta com espaço e ação')
  const principal = join(raiz, 'principal')
  const wt = join(raiz, 'wt')
  const gitdir = join(principal, '.git', 'worktrees', 'wt')
  mkdirSync(gitdir, { recursive: true })
  mkdirSync(wt)
  writeFileSync(join(principal, '.git', 'config'), `[core]\n\tbare = false\n[remote "origin"]\n\turl = https://github.com/Dono/Projeto.git\n`)
  writeFileSync(join(gitdir, 'commondir'), '../..\n')
  writeFileSync(join(gitdir, 'gitdir'), join(wt, '.git') + '\n')
  writeFileSync(join(gitdir, 'HEAD'), 'ref: refs/heads/wt\n')
  writeFileSync(join(wt, '.git'), `gitdir: ${gitdir}\n`)
  expect(conferirClone(principal, URL)).toBe('mesmo')
  expect(conferirClone(wt, URL)).toBe('mesmo')
  expect(conferirClone(wt, 'https://github.com/outro/projeto')).toBe('outro')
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
