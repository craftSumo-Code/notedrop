import {
  ClockIcon,
  ListChecksIcon,
  PencilSimpleIcon,
  SlidersHorizontalIcon
} from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import type { AgentView } from '../../lib/agentViews'

export const agentViewInfo: Record<AgentView, { label: string; icon: Icon; empty: string }> = {
  drafts: { label: 'Borradores', icon: PencilSimpleIcon, empty: 'No hay pedidos aquí todavía' },
  working: { label: 'En curso', icon: ClockIcon, empty: 'No hay pedidos aquí todavía' },
  review: { label: 'Para revisar', icon: ListChecksIcon, empty: 'No hay pedidos aquí todavía' },
  agents: { label: 'Agentes', icon: SlidersHorizontalIcon, empty: 'No hay agentes aquí todavía' }
}
