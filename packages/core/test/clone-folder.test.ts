// Folder that already exists in place of the clone: it is only reused if it is a clone of the same address.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { checkClone } from '../src/node/clone.ts'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-clone-'))
const URL = 'https://github.com/dono/projeto'

function clone(url: string, asFile = false) {
  const dir = join(tmp(), 'projeto')
  mkdirSync(dir, { recursive: true })
  const config = `[core]\n\trepositoryformatversion = 0\n[remote "origin"]\n\turl = ${url}\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n`
  if (asFile) {
    // Submodule: .git is a file that points to the git folder, which has its config.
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

it('a clone of the same address, with or without .git, a trailing slash, uppercase or over ssh, is the same', () => {
  for (const u of [URL, URL + '.git', URL + '/', 'https://GitHub.com/dono/projeto.git', 'git@github.com:dono/projeto.git']) expect(checkClone(clone(u), URL), u).toBe('mesmo')
  expect(checkClone(clone(URL, true), URL + '.git')).toBe('mesmo')
})

it('a worktree (git worktree add) reads the config from the common git folder', () => {
  // How git sets it up: the worktree's .git points to .git/worktrees/<nome>, which has no config, and the
  // commondir file of that folder leads to the common folder, where the config with the origin lives.
  const root = join(tmp(), 'pasta com espaço e ação')
  const main = join(root, 'principal')
  const wt = join(root, 'wt')
  const gitdir = join(main, '.git', 'worktrees', 'wt')
  mkdirSync(gitdir, { recursive: true })
  mkdirSync(wt)
  writeFileSync(join(main, '.git', 'config'), `[core]\n\tbare = false\n[remote "origin"]\n\turl = https://github.com/Dono/Projeto.git\n`)
  writeFileSync(join(gitdir, 'commondir'), '../..\n')
  writeFileSync(join(gitdir, 'gitdir'), join(wt, '.git') + '\n')
  writeFileSync(join(gitdir, 'HEAD'), 'ref: refs/heads/wt\n')
  writeFileSync(join(wt, '.git'), `gitdir: ${gitdir}\n`)
  expect(checkClone(main, URL)).toBe('mesmo')
  expect(checkClone(wt, URL)).toBe('mesmo')
  expect(checkClone(wt, 'https://github.com/outro/projeto')).toBe('outro')
})

it('a clone of another address is another; a folder without git, without origin or with an unreadable config is sem-git', () => {
  expect(checkClone(clone('https://github.com/outro/projeto'), URL)).toBe('outro')
  const standalone = join(tmp(), 'solta')
  mkdirSync(standalone)
  writeFileSync(join(standalone, 'README.md'), 'oi')
  expect(checkClone(standalone, URL)).toBe('sem-git')
  const noOrigin = join(tmp(), 'sem-origin')
  mkdirSync(join(noOrigin, '.git'), { recursive: true })
  writeFileSync(join(noOrigin, '.git', 'config'), '[core]\n\tbare = false\n')
  expect(checkClone(noOrigin, URL)).toBe('sem-git')
  const noConfig = join(tmp(), 'sem-config')
  mkdirSync(join(noConfig, '.git'), { recursive: true })
  expect(checkClone(noConfig, URL)).toBe('sem-git')
})
