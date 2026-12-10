import type { Note } from '../../../shared/types'

export type SortField = 'updatedAt' | 'createdAt' | 'title'
export type SortDir = 'asc' | 'desc'
export type Sort = { field: SortField; dir: SortDir }

export const DEFAULT_SORT: Sort = { field: 'updatedAt', dir: 'desc' }

export const sortLabels: Record<SortField, string> = {
  updatedAt: 'Fecha de edición',
  createdAt: 'Fecha de creación',
  title: 'Título'
}

const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true })

export function sortNotes(notes: Note[], sort: Sort): Note[] {
  const sign = sort.dir === 'asc' ? 1 : -1
  return [...notes].sort((a, b) => {
    const diff =
      sort.field === 'title'
        ? collator.compare(a.title || 'Sin título', b.title || 'Sin título')
        : a[sort.field] - b[sort.field]
    return diff * sign
  })
}

export function nextSort(current: Sort, field: SortField): Sort {
  if (current.field === field) {
    return { field, dir: current.dir === 'asc' ? 'desc' : 'asc' }
  }
  return { field, dir: field === 'title' ? 'asc' : 'desc' }
}

export function parseSort(value: string | null): Sort {
  try {
    const parsed = JSON.parse(value ?? '')
    if (parsed.field in sortLabels && (parsed.dir === 'asc' || parsed.dir === 'desc')) {
      return { field: parsed.field, dir: parsed.dir }
    }
  } catch {
    // Fall through to the default
  }
  return DEFAULT_SORT
}
