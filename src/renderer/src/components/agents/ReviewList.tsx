import type { Note, Notebook } from '../../../../shared/types'
import type { NoteGroup } from '../../lib/agentViews'
import NoteGroupList from './NoteGroupList'
import Proposal from './Proposal'
import RequestSummary from './RequestSummary'

type Props = {
  groups: NoteGroup[]
  notebooks: Notebook[]
  onOpenNote: (note: Note) => void
  onAccept: (id: string) => Promise<void>
  onDiscard: (id: string) => Promise<void>
}

export default function ReviewList({ onAccept, onDiscard, ...list }: Props): React.JSX.Element {
  return (
    <NoteGroupList
      {...list}
      startUnfolded
      renderRow={(request) => <RequestSummary request={request} />}
      renderDetail={({ id, original, result }) => (
        <Proposal
          original={original}
          result={result ?? ''}
          onAccept={() => onAccept(id)}
          onDiscard={() => onDiscard(id)}
        />
      )}
    />
  )
}
