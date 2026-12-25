// What tells a folder from another one put in its place: a change asked for one skill never lands on another
// (manager/scan-installed.md R8, manager/manage-cursor-and-codex.md R8).
import { lstatSync } from 'node:fs'

/**
 * The folder (or file) itself, whatever its path: turning a skill off moves it, and its mark goes along. Off Windows a new folder
 * may get the number of one that was deleted, so the moment it was created counts too; Windows never gives a number again,
 * and there a new folder may take the creation time of the one it replaces. Empty when there is no such folder.
 */
export function folderMark(dir: string): string {
  try {
    const { dev, ino, birthtimeNs } = lstatSync(dir, { bigint: true })
    return `${dev}:${ino}${process.platform === 'win32' ? '' : `:${birthtimeNs}`}`
  } catch {
    return ''
  }
}

/** Whether something else is now where the entry was when its mark was read. An entry with no mark, or nothing there now, says no. */
export function replacedOnDisk(e: { path?: string | null; mark?: string | undefined }): boolean {
  const now = e.path && e.mark ? folderMark(e.path) : ''
  return now !== '' && now !== e.mark
}
