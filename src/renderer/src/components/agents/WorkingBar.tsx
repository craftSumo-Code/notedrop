import { workingTitle } from '../../lib/agentViews'
import Robot from './Robot'
import StopAllButton from './StopAllButton'

type Props = {
  working: number
  summarizing: boolean
  /** Requests that stopping would bring back, which may be more than the ones shown. */
  stoppable: number
  onStopAll: () => Promise<void>
}

/** The violet bar under the editor while there are agents at work. */
export default function WorkingBar({
  working,
  summarizing,
  stoppable,
  onStopAll
}: Props): React.JSX.Element {
  return (
    <div
      className="@container flex min-h-14 shrink-0 items-center gap-3 border-t border-agent-700
        bg-agent-900 py-2 pr-5 pl-7 text-sm"
    >
      <div
        role="status"
        aria-label="En curso"
        className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3"
      >
        <Robot state={summarizing ? 'working' : 'blink'} size={28} />
        <span className="font-semibold text-strong">{workingTitle(working)}</span>
        <span className="text-13 text-strong">Podés seguir comentando otros párrafos</span>
      </div>
      <StopAllButton working={stoppable} opens="up" onStop={onStopAll} />
    </div>
  )
}
