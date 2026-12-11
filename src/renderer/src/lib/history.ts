export type Entry = { view: string; noteId: string | null }
export type History = { entries: Entry[]; index: number }

const LIMIT = 100

export function startHistory(entry: Entry): History {
  return { entries: [entry], index: 0 }
}

function same(a: Entry | undefined, b: Entry): boolean {
  return a !== undefined && a.view === b.view && a.noteId === b.noteId
}

export function push(history: History, entry: Entry): History {
  if (same(history.entries[history.index], entry)) {
    return history
  }
  const entries = [...history.entries.slice(0, history.index + 1), entry].slice(-LIMIT)
  return { entries, index: entries.length - 1 }
}

function step(
  history: History,
  delta: -1 | 1,
  exists: (noteId: string | null) => boolean
): { history: History; entry: Entry } | null {
  for (let i = history.index + delta; i >= 0 && i < history.entries.length; i += delta) {
    const entry = history.entries[i]
    if (exists(entry.noteId)) {
      return { history: { ...history, index: i }, entry }
    }
  }
  return null
}

export function back(
  history: History,
  exists: (noteId: string | null) => boolean
): { history: History; entry: Entry } | null {
  return step(history, -1, exists)
}

export function forward(
  history: History,
  exists: (noteId: string | null) => boolean
): { history: History; entry: Entry } | null {
  return step(history, 1, exists)
}
