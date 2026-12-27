import type { Note, Notebook } from '../../../../shared/types'
import type { NoteGroup } from '../../lib/agentViews'
import DraftDetail from './DraftDetail'
import NoteGroupList from './NoteGroupList'
import RequestSummary from './RequestSummary'

type Props = {
  groups: NoteGroup[]
  notebooks: Notebook[]
  onOpenNote: (note: Note) => void
  onUpdate: (id: string, prompt: string) => Promise<void>
  onRemove: (id: string) => Promise<void>
}

export default function DraftsList({ onUpdate, onRemove, ...list }: Props): React.JSX.Element {
  return (
    <NoteGroupList
      {...list}
      renderRow={(request) => <RequestSummary request={request} />}
      renderDetail={(request) => (
        <DraftDetail request={request} onUpdate={onUpdate} onRemove={onRemove} />
      )}
      renderBelow={({ error }) =>
        error && <p className="pr-3 pb-1.5 pl-[46px] text-13 text-danger-fg">{error}</p>
      }
    />
  )
}
