import type { Notebook } from '../../../shared/types'

export function childrenOf(notebooks: Notebook[], parentId: string | null): Notebook[] {
  return notebooks.filter((nb) => nb.parentId === parentId)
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
