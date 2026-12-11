import {
  CheckCircleIcon,
  PauseCircleIcon,
  PlayCircleIcon,
  XCircleIcon
} from '@phosphor-icons/react'
import type { NoteStatus } from '../../../shared/types'

const icons = {
  active: { Icon: PlayCircleIcon, color: 'text-accent-300' },
  onHold: { Icon: PauseCircleIcon, color: 'text-yellow' },
  completed: { Icon: CheckCircleIcon, color: 'text-green' },
  dropped: { Icon: XCircleIcon, color: 'text-red' }
}

type Props = { status: NoteStatus; size?: number; className?: string }

export default function StatusIcon({
  status,
  size = 16,
  className = ''
}: Props): React.JSX.Element | null {
  if (status === 'none') return null
  const { Icon, color } = icons[status]
  return <Icon size={size} weight="fill" className={`shrink-0 ${color} ${className}`} />
}
