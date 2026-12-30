import type { Note } from '../../../shared/types'

function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

export function searchByName<T extends { name: string }>(items: T[], query: string): T[] {
  const needle = fold(query.trim())
  if (!needle) {
    return items
  }

  return items.filter((item) => fold(item.name).includes(needle))
}

/** Notes that match, plus the one with id `keep` even if it doesn't. */
export function searchNotes(notes: Note[], query: string, keep: string | null = null): Note[] {
  const needle = fold(query.trim())
  if (!needle) {
    return notes
  }

  return notes.filter(
    (n) => n.id === keep || fold(n.title).includes(needle) || fold(n.body).includes(needle)
  )
}
