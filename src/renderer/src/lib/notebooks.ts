import type { Notebook } from '../../../shared/types'
import { searchByName } from './search'

export function childrenOf(notebooks: Notebook[], parentId: string | null): Notebook[] {
  return notebooks.filter((nb) => nb.parentId === parentId)
}

/** From the root down to the notebook `id`; empty if it doesn't exist. */
export function pathTo(notebooks: Notebook[], id: string | null): Notebook[] {
  const path: Notebook[] = []
  let current = notebooks.find((nb) => nb.id === id)
  while (current) {
    path.unshift(current)
    const parentId = current.parentId
    current = notebooks.find((nb) => nb.id === parentId)
  }
  return path
}

/**
 * The descendants of `rootId` (every notebook if null) whose name matches, along with the parents
 * that lead to them from there.
 */
export function searchTree(
  notebooks: Notebook[],
  query: string,
  rootId: string | null
): Notebook[] {
  const found = new Set<string>()
  for (const match of searchByName(notebooks, query)) {
    const path = pathTo(notebooks, match.id)
    const rootIndex = path.findIndex((nb) => nb.id === rootId)
    if (rootId !== null && rootIndex < 0) continue
    for (const nb of path.slice(rootIndex + 1)) {
      found.add(nb.id)
    }
  }
  return notebooks.filter((nb) => found.has(nb.id))
}

export function subtreeIds(notebooks: Notebook[], id: string): Set<string> {
  const ids = new Set([id])
  for (const current of ids) {
    for (const child of childrenOf(notebooks, current)) {
      ids.add(child.id)
    }
  }
  return ids
}

/** The tree once `id` is deleted: its children go up to its parent. */
export function withoutNotebook(notebooks: Notebook[], id: string): Notebook[] {
  const parentId = notebooks.find((nb) => nb.id === id)?.parentId ?? null
  return notebooks
    .filter((nb) => nb.id !== id)
    .map((nb) => (nb.parentId === id ? { ...nb, parentId } : nb))
}

export function withSubtreeCounts(
  counts: Record<string, number>,
  notebooks: Notebook[]
): Record<string, number> {
  const totals = { ...counts }
  for (const nb of notebooks) {
    let total = 0
    for (const id of subtreeIds(notebooks, nb.id)) {
      total += counts[id] ?? 0
    }
    totals[nb.id] = total
  }
  return totals
}

export type TreeEntry = { notebook: Notebook; depth: number }

/** Notebooks in tree order (each parent followed by its children), skipping the `exclude` ids. */
export function flattenTree(notebooks: Notebook[], exclude = new Set<string>()): TreeEntry[] {
  const entries: TreeEntry[] = []
  const walk = (parentId: string | null, depth: number): void => {
    for (const nb of childrenOf(notebooks, parentId)) {
      if (exclude.has(nb.id)) continue
      entries.push({ notebook: nb, depth })
      walk(nb.id, depth + 1)
    }
  }
  walk(null, 0)
  return entries
}
