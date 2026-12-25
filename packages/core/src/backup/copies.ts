// The library backups in the person's Drive: the size limit, how many copies each computer keeps and which ones go.
// Pure: the agent lists the copies in Drive and deletes the ones this returns (manager/drive-backup-and-export.md).

/** A copy above this size (the uploaded file, in bytes) is refused before any request: 20 MB. */
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024

/** A copy with more items is refused, going and coming: no real library gets there, and one made to stop a computer would take minutes. */
export const MAX_BACKUP_ITEMS = 3000

/** How many copies each computer keeps in Drive. */
export const KEEP_COPIES = 5

/** A copy as Drive lists it: the computer's id and name and the date come from the file's appProperties. */
export interface BackupCopyInfo {
  id: string
  device: string
  computer: string
  at: string
  size: number
}

/** Newest first: by date, then by id, so the order never depends on the listing. */
export const byNewest = (a: BackupCopyInfo, b: BackupCopyInfo) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id)

/**
 * The copies of `device` beyond the `keep` newest ones, which the backup deletes after a new upload. Copies of another
 * computer are never returned: one computer never deletes another's copies.
 */
export function copiesToPrune(copies: readonly BackupCopyInfo[], device: string, keep = KEEP_COPIES): BackupCopyInfo[] {
  return copies
    .filter((c) => c.device === device)
    .sort(byNewest)
    .slice(Math.max(0, keep))
}
