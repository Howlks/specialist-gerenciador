// readGitInfo: a git folder read straight from its files, in temporary folders removed after the file.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readGitInfo } from '../src/node/git-info.ts'
import { tempFolder } from './temp-folder.ts'

const A = 'a'.repeat(40)
const B = 'b'.repeat(40)

function repo(files: Record<string, string>): string {
  const dir = tempFolder('sa-git-info-')
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(join(dir, rel, '..'), { recursive: true })
    writeFileSync(join(dir, rel), text)
  }
  return dir
}

describe('readGitInfo', () => {
  it('a folder without .git has no git', () => {
    expect(readGitInfo(repo({ 'README.md': '# x\n' }))).toBeNull()
  })

  it('a detached HEAD is the commit, without a branch', () => {
    expect(readGitInfo(repo({ '.git/HEAD': A + '\n' }))).toEqual({ url: null, commit: A, branch: null })
  })

  it('a branch without a loose ref takes the commit from packed-refs', () => {
    const dir = repo({ '.git/HEAD': 'ref: refs/heads/main\n', '.git/packed-refs': `# pack-refs with: peeled\n${B} refs/heads/main\n` })
    expect(readGitInfo(dir)).toEqual({ url: null, commit: B, branch: 'main' })
  })

  it('a .git file with gitdir follows it; a .git file without gitdir has no git', () => {
    const real = repo({ '.git/HEAD': A + '\n', '.git/config': '[remote "origin"]\n\turl = git@github.com:Dono/Repo.git\n' })
    const linked = repo({ '.git': `gitdir: ${join(real, '.git')}\n` })
    expect(readGitInfo(linked)).toEqual({ url: 'git@github.com:Dono/Repo.git', commit: A, branch: null })
    expect(readGitInfo(repo({ '.git': 'nothing here\n' }))).toBeNull()
  })
})
