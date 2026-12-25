import { workingTitle } from '../../lib/agentViews'
import Robot from './Robot'

type Props = { working: number; summarizing: boolean }

/** The violet bar under the editor while there are agents at work. */
export default function WorkingBar({ working, summarizing }: Props): React.JSX.Element {
  return (
    <div
      role="status"
      aria-label="En curso"
      className="flex min-h-14 shrink-0 flex-wrap content-center items-center gap-x-3 border-t
        border-agent-700 bg-agent-900 py-2 pr-5 pl-7 text-sm"
    >
      <Robot state={summarizing ? 'working' : 'blink'} size={28} />
      <span className="font-semibold text-strong">{workingTitle(working)}</span>
      <span className="text-13 text-strong">Podés seguir comentando otros párrafos</span>
    </div>
  )
}
