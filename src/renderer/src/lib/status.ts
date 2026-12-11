import type { NoteStatus } from '../../../shared/types'

export const statusLabels: Record<NoteStatus, string> = {
  none: 'Sin estado',
  active: 'Activa',
  onHold: 'En espera',
  completed: 'Completada',
  dropped: 'Descartada'
}

/** Statuses listed in the sidebar and in filters (everything except "none"). */
export const listedStatuses: Exclude<NoteStatus, 'none'>[] = [
  'active',
  'onHold',
  'completed',
  'dropped'
]

export const statusKey = (status: NoteStatus): string => `status:${status}`

export function statusFromKey(key: string): NoteStatus | undefined {
  if (!key.startsWith('status:')) return undefined
  const status = key.slice('status:'.length) as NoteStatus
  return status in statusLabels ? status : undefined
}
