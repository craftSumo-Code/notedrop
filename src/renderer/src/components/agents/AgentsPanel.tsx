import type { Note, Notebook, AgentRequest } from '../../../../shared/types'
import { countWorking, groupByNote, groupsSummary } from '../../lib/agentViews'
import type { AgentView } from '../../lib/agentViews'
import PanelHeader from '../PanelHeader'
import type { PanelProps } from '../PanelHeader'
import DraftsList from './DraftsList'
import SendAllButton from './SendAllButton'
import StopAllButton from './StopAllButton'
import { agentViewInfo } from './views'

type Props = PanelProps & {
  view: AgentView
  requests: AgentRequest[]
  notes: Note[]
  notebooks: Notebook[]
  onOpenNote: (note: Note) => void
  onUpdateRequest: (id: string, prompt: string) => Promise<void>
  onRemoveRequest: (id: string) => Promise<void>
  onSendAll: () => void
  onStopAll: () => Promise<void>
}

export default function AgentsPanel({
  view,
  requests,
  notes,
  notebooks,
  onOpenNote,
  onUpdateRequest,
  onRemoveRequest,
  onSendAll,
  onStopAll,
  ...panel
}: Props): React.JSX.Element {
  const { label, icon, empty } = agentViewInfo[view]
  const drafts =
    view === 'drafts'
      ? groupByNote(
          requests.filter((r) => r.status === 'draft'),
          notes
        )
      : []

  return (
    <div className="flex h-full flex-col">
      <PanelHeader title={label} icon={icon} iconClass="text-agent-300" {...panel}>
        {drafts.length > 0 && (
          <>
            <span className="min-w-0 flex-1 truncate text-13 text-muted">
              {groupsSummary(drafts)}
            </span>
            <SendAllButton onClick={onSendAll} />
          </>
        )}
        {view === 'working' && (
          <div className="ml-auto">
            <StopAllButton working={countWorking(requests)} opens="down" onStop={onStopAll} />
          </div>
        )}
      </PanelHeader>
      {drafts.length > 0 ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <DraftsList
            groups={drafts}
            notebooks={notebooks}
            onOpenNote={onOpenNote}
            onUpdate={onUpdateRequest}
            onRemove={onRemoveRequest}
          />
        </div>
      ) : (
        <p className="flex flex-1 items-center justify-center px-6 text-center text-muted">
          {empty}
        </p>
      )}
    </div>
  )
}
