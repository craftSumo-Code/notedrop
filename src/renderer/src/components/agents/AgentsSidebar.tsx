import { agentViews } from '../../lib/agentViews'
import type { AgentView, PendingCounts } from '../../lib/agentViews'
import Robot from './Robot'
import { agentViewInfo } from './views'

type Props = {
  selected: AgentView
  pending: PendingCounts
  agentCount: number
  onSelect: (view: AgentView) => void
}

export default function AgentsSidebar({
  selected,
  pending,
  agentCount,
  onSelect
}: Props): React.JSX.Element {
  return (
    <section
      aria-label="Agentes"
      className="flex w-55 shrink-0 flex-col border-r border-border bg-surface"
    >
      <div className="drag flex h-16 shrink-0 items-center gap-2.75 border-b border-border px-3.5">
        <Robot state={pending.working > 0 ? 'working' : 'blink'} size={26} />
        <h2 className="truncate text-[17px] font-semibold">Notebooks</h2>
      </div>
      <ul className="flex flex-col gap-0.5 overflow-y-auto px-2 py-2.5">
        {agentViews.map((view) => {
          const { label, icon: ViewIcon } = agentViewInfo[view]
          const count = view === 'agents' ? agentCount : pending[view]
          const highlighted = view !== 'agents' && count > 0

          return (
            <li key={view}>
              <button
                type="button"
                aria-current={view === selected ? 'page' : undefined}
                data-selected={view === selected}
                onClick={() => onSelect(view)}
                className="group flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm
                  text-fg hover:bg-row-hover data-[selected=true]:bg-agent-900 data-[selected=true]:font-medium
                  data-[selected=true]:text-agent-300 focus-visible:outline-2 focus-visible:outline-focus"
              >
                <ViewIcon
                  size={16}
                  className="shrink-0 text-muted group-data-[selected=true]:text-agent-300"
                />
                <span className="flex-1 truncate">{label}</span>
                <span
                  data-count={view}
                  className={
                    highlighted
                      ? 'min-w-5 rounded-full bg-agent-700 px-1.5 py-px text-center text-xs font-semibold text-agent-700-fg'
                      : 'pr-1.5 text-xs font-normal text-muted'
                  }
                >
                  {count}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
