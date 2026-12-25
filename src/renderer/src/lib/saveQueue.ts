export type SaveQueue<T> = {
  /**
   * Writes `item` after the ones under way and resolves when it is written. Without an item, it
   * waits for those. Rejects when the last write fails.
   */
  flush: (item: T | null, write: (item: T) => Promise<void>) => Promise<void>
  /** What is being written right now, the oldest first. */
  underWay: () => T[]
}

export function createSaveQueue<T>(): SaveQueue<T> {
  const writing = new Map<T, Promise<void>>()

  return {
    flush: (item, write) => {
      const last = [...writing.values()].at(-1)
      if (item === null) {
        return last ?? Promise.resolve()
      }
      // A failed write must not hold back the next one
      const next = last ? last.catch(() => {}).then(() => write(item)) : write(item)
      writing.set(item, next)
      const done = (): void => {
        writing.delete(item)
      }
      next.then(done, done)
      return next
    },
    underWay: () => [...writing.keys()]
  }
}
