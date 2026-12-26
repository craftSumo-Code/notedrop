import type { Note, Notebook } from '../../../../shared/types'
import type { NoteGroup } from '../../lib/agentViews'
import DraftDetail from './DraftDetail'
import NoteGroupList from './NoteGroupList'
import Robot from './Robot'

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
      renderRow={({ agentName, prompt, line }) => (
        <>
          <Robot state="still" size={20} />
          <span className="max-w-[40%] shrink-0 truncate font-medium text-agent-300">
            {agentName}
          </span>
          <span className="min-w-0 flex-1 truncate text-fg" title={prompt}>
            {prompt}
          </span>
          <span className="shrink-0 text-13 text-muted">Línea {line}</span>
        </>
      )}
      renderDetail={(request) => (
        <DraftDetail request={request} onUpdate={onUpdate} onRemove={onRemove} />
      )}
    />
  )
}
