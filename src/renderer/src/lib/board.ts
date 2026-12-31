import type { NotebookTemplate } from '../../../shared/notebookTemplates'
import type { Note, NoteStatus } from '../../../shared/types'
import { statusLabels } from './status'

const KEY = 'boardNotebooks'

export type BoardColumn = { status: NoteStatus; label: string }

/** Columns of a board, one per status. Dropped notes are not on it. */
export const boardColumns: BoardColumn[] = [
  // A note without a status is a task nobody has started
  { status: 'none', label: 'Por hacer' },
  { status: 'active', label: statusLabels.active },
  { status: 'onHold', label: statusLabels.onHold },
  { status: 'completed', label: statusLabels.completed }
]

/** Where a card in that status can go: the other columns, or off the board. */
export function moveTargets(status: NoteStatus): BoardColumn[] {
  const dropped: BoardColumn = { status: 'dropped', label: statusLabels.dropped }
  return [...boardColumns, dropped].filter((column) => column.status !== status)
}

/** The cards of a column: the last one that moved or was edited goes first. */
export function cardsIn(notes: Note[], status: NoteStatus): Note[] {
  return notes.filter((note) => note.status === status).sort((a, b) => b.updatedAt - a.updatedAt)
}

/** What a notebook made from the template has inside: its notebooks, or the columns of its board. */
export function templateParts(template: NotebookTemplate): string[] {
  return (template.board ? boardColumns : template.notebooks).map((part) =>
    'label' in part ? part.label : part.name
  )
}

export function parseBoards(value: string | null): string[] {
  try {
    const ids: unknown = JSON.parse(value ?? '')
    if (Array.isArray(ids) && ids.every((id) => typeof id === 'string')) {
      return ids
    }
  } catch {
    // Fall through to none
  }
  return []
}

/** Ids of the notebooks that open as a board. */
export function loadBoards(): string[] {
  try {
    return parseBoards(localStorage.getItem(KEY))
  } catch {
    return []
  }
}

export function saveBoards(ids: string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids))
  } catch {
    // Boards just won't be remembered
  }
}
