import type { NoteChanges } from '../../../shared/types'

/**
 * Note changes not yet confirmed by the database, one entry per note.
 * An entry only goes away once it is saved, so a failed or interrupted save can be retried.
 */
export type PendingSaves = {
  get: (id: string) => NoteChanges | undefined
  set: (id: string, changes: NoteChanges) => void
  drop: (ids: string[]) => void
  /** Returns whether every note was saved. */
  flush: (save: (id: string, changes: NoteChanges) => Promise<void>) => Promise<boolean>
  /** Same as flush, for when the page is closing and can't wait. */
  flushSync: (save: (id: string, changes: NoteChanges) => boolean) => boolean
}

export function createPendingSaves(): PendingSaves {
  const pending = new Map<string, NoteChanges>()

  return {
    get: (id) => pending.get(id),
    set: (id, changes) => {
      pending.set(id, changes)
    },
    drop: (ids) => ids.forEach((id) => pending.delete(id)),
    flush: async (save) => {
      const results = await Promise.all(
        [...pending].map(async ([id, changes]) => {
          // If the entry is replaced meanwhile, its result belongs to the next save
          const isCurrent = (): boolean => pending.get(id) === changes
          try {
            await save(id, changes)
            if (isCurrent()) pending.delete(id)
            return true
          } catch {
            return !isCurrent()
          }
        })
      )
      return results.every(Boolean)
    },
    flushSync: (save) => {
      for (const [id, changes] of [...pending]) {
        if (save(id, changes)) pending.delete(id)
      }
      return pending.size === 0
    }
  }
}
