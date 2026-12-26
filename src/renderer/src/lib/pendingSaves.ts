/**
 * Changes not yet confirmed by the database, one entry per note.
 * An entry only goes away once it is saved, so a failed or interrupted save can be retried.
 */
export type PendingSaves<T> = {
  get: (id: string) => T | undefined
  set: (id: string, changes: T) => void
  drop: (ids: string[]) => void
  /** Everything not confirmed yet, including what is being saved right now. */
  values: () => T[]
  /**
   * Saves what is pending once the saves under way finish, so an older version never lands on top
   * of a newer one. Returns whether every note was saved.
   */
  flush: (save: (id: string, changes: T) => Promise<void>) => Promise<boolean>
  /** Same as flush, for when the page is closing and can't wait. */
  flushSync: (save: (id: string, changes: T) => boolean) => boolean
}

export function createPendingSaves<T>(): PendingSaves<T> {
  const pending = new Map<string, T>()
  let underWay: Promise<boolean> | null = null

  const saveAll = async (save: (id: string, changes: T) => Promise<void>): Promise<boolean> => {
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
  }

  return {
    get: (id) => pending.get(id),
    set: (id, changes) => {
      pending.set(id, changes)
    },
    drop: (ids) => ids.forEach((id) => pending.delete(id)),
    values: () => [...pending.values()],
    flush: (save) => {
      const next = underWay ? underWay.then(() => saveAll(save)) : saveAll(save)
      underWay = next
      next.finally(() => {
        if (underWay === next) underWay = null
      })
      return next
    },
    flushSync: (save) => {
      for (const [id, changes] of [...pending]) {
        if (save(id, changes)) pending.delete(id)
      }
      return pending.size === 0
    }
  }
}
