import { pendingLabel, pendingTotal } from '../../lib/agentViews'
import type { PendingCounts } from '../../lib/agentViews'
import Robot from './Robot'

type Props = { pending: PendingCounts; open: boolean; onClick: () => void }

export default function RobotButton({ pending, open, onClick }: Props): React.JSX.Element {
  const total = pendingTotal(pending)
  const label = pendingLabel(pending)

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-current={open ? 'page' : undefined}
      data-selected={open}
      onClick={onClick}
      className={`flex h-6.5 items-center gap-1.25 rounded-md bg-agent-900 pl-1 text-xs font-semibold
        text-agent-300 data-[selected=true]:bg-agent-700 data-[selected=true]:text-agent-700-fg
        focus-visible:outline-2 focus-visible:outline-focus ${total > 0 ? 'pr-1.75' : 'pr-1'}`}
    >
      <Robot state={pending.working > 0 ? 'working' : 'still'} size={20} />
      {total > 0 && <span>{total}</span>}
    </button>
  )
}
