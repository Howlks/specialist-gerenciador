# Items of one name in the copies

> Status: ready · Area: core

## What it does

Two items of the library may have one name: the person stores `docs`, writes another `docs` and stores it too. This spec says how the Drive backup (`manager/drive-backup-and-export.md`) and the Git backup (`core/git-backup.md`) carry them, bring them back and tell them apart.

## Rules

**In a copy**
R1. A copy has both items, each record with its own file (matched by `storedPath`, never by the id), counts two, and judges each one alone: a secret in one leaves out only that one. The records keep the library's id, so an older version still reads the copy; the plan, the result and the lists show the second one as `docs#2`, the id of the screens. Two records of one file bring one.
R2. A copy made up to 3.66.1 may have a file with no record: it gets one from the record of its name, with nothing the other item said of itself, and is judged like any other. When no single name fits, a restore lists it by its place as refused, and a send to the repository puts it back as it is, listed as kept, or takes it out when it has the name of a private item.

**Bringing it back**
R3. What is already here is decided before the import, by the content, compared without secret values and with `~`: the library compares what arrives as it is, and a connector whose secret the copy does not have would come in as a second, empty one. No place a copy names is read before the import accepted its record. A file is opened once, and checked and read by that descriptor (`packages/core/src/node/read-regular.ts`). A folder here with a link, a pipe, over 40 MB or 20,000 entries is equal to nothing.
R4. The same content is already here: the one here stays, with its secret. The equal ones of each name (same AI and kind) are paired first. When none of that name is left here, in the library or in the AI, everything left in the copy comes in. When one is left here, the ones left in the copy may be other versions of it, and nothing says which: they stay out, the plan names each one and says another version is already here, and they come in, as more items, only when the person asks. The same copy restored twice changes nothing the second time. A copy brings up to 50 items of one name: the others are refused by name and stay in the copy. A copy with more than 3,000 items in all (`MAX_BACKUP_ITEMS`), the ones found with no record included, is refused whole with `too-many`, to send and to restore, and nothing changes.

**In the repository**
R5. A send finds which item of the repository is which by the content, then by the place. `git-backup.json` notes the place of each one that was here (`had`): only the one the person took out goes out, and one that did not come in here stays. A note of an older version has the name alone; with two of that name in the repository it says nothing of either, and both stay.
R6. A version a pull left out by name is noted with the hash of its record and files (`others`). In the next send, what differs here takes the place of the noted ones, one by one, and the plan and the commit name each one replaced; the history keeps it. So two computers that edit items of one name in turn keep the number they had. Any that is left, because this computer has fewer, stays.
R7. Only the very version noted gives its place. When the person deleted their own item, when the repository has another content there, or when the note is damaged or was prepared by someone else, nothing takes its place, and the plan says it stays.

## Files

- `packages/core/src/node/same-name.ts` — `shownIds`, `lostRecords`, `filesUnder` (R1, R2)
- `packages/core/src/node/drive-backup.ts` — `buildBackup`, `restoreBackup`, `createSameHere` (R1 to R4)
- `packages/core/src/node/git-backup.ts` — `sameItems`, `planPush`, `applyPull` (R5 to R7)

## Tests

- `packages/core/test/drive-backup.test.ts` — a connector and a skill, two of each: the records, the count, a secret in one, the emptied fields, the restore on an empty and on the same home; a copy of 3.66.0 with a file and no record; a second restore adds nothing, another version stays out until it is asked for, no empty second connector comes in, stored or in use, and the 51st of a name is refused (R1 to R4)
- `packages/core/test/backup-reads.test.ts` — what a prepared copy makes the plan read; a file that grows or becomes a link while it is read (R3)
- `packages/core/test/git-backup.test.ts` — two sent, brought to a computer that gets only one, taken out one at a time, one that can no longer go, files with no record (R2, R5); two computers that edit one of one, two and three items in turn, ten times, with and without a secret, with no growth, and the same items on both after one asks for the other versions; sends in turn with nothing changed make no commit (R4 to R6); a version left out by a pull, when the person deletes or edits their own before the send, when the repository changed, and with a damaged or prepared note (R7)
- `apps/manager/tests/agent/drive-backup.test.ts` and `apps/manager/tests/interface/drive-backup.test.tsx` — the choice in the agent and in the window (R4)

## Known failures

- Two items of one name are told apart by content and place alone: when the person edits both between two sends, on a computer that had noted other versions, the ones replaced are picked in the order of the copy. The plan names them, and the history keeps them.
- The library compares each item it receives with every one of the same place, and reads the file of each again: 50 of one name are quick, and 3,000 would not be (R4).
