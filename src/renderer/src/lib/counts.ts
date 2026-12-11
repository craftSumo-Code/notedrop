import type { Note } from '../../../shared/types'

function add(counts: Record<string, number>, key: string): void {
  counts[key] = (counts[key] ?? 0) + 1
}

export function countNotes(notes: Note[]): Record<string, number> {
  const counts: Record<string, number> = { all: 0, favorites: 0, trash: 0 }
  for (const note of notes) {
    if (note.deletedAt !== null) {
      add(counts, 'trash')
      continue
    }

    add(counts, 'all')
    if (note.favorite) {
      add(counts, 'favorites')
    }
    if (note.status !== 'none') {
      add(counts, `status:${note.status}`)
    }
    add(counts, note.notebookId)
    for (const tag of note.tags) {
      add(counts, tag.id)
    }
  }
  return counts
}
