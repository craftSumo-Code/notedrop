import { useEffect } from 'react'
import { SidebarSimpleIcon } from '@phosphor-icons/react'
import type { Note, Notebook, AgentRequest } from '../../../../shared/types'
import { countWorking, groupByNote, groupsSummary } from '../../lib/agentViews'
import type { AgentView } from '../../lib/agentViews'
import { iconBtn } from '../../lib/iconButton'
import { ExpandButton, NavButtons } from '../ToolbarButtons'
import type { NavProps } from '../ToolbarButtons'
import Tooltip from '../Tooltip'
import DraftsList from './DraftsList'
import SendAllButton from './SendAllButton'
import StopAllButton from './StopAllButton'
import { agentViewInfo } from './views'

const isMac = navigator.userAgent.includes('Mac')

type Props = NavProps & {
  view: AgentView
  expanded: boolean
  onToggleExpand: () => void
  sidebarVisible: boolean
  onToggleSidebar: () => void
  onNewNote: () => void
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
  expanded,
  onToggleExpand,
  sidebarVisible,
  onToggleSidebar,
  onNewNote,
  requests,
  notes,
  notebooks,
  onOpenNote,
  onUpdateRequest,
  onRemoveRequest,
  onSendAll,
  onStopAll,
  ...nav
}: Props): React.JSX.Element {
  const { label, icon: ViewIcon, empty } = agentViewInfo[view]
  const drafts =
    view === 'drafts'
      ? groupByNote(
          requests.filter((r) => r.status === 'draft'),
          notes
        )
      : []

  // The note list, which owns the "new note" button, is not on screen here
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'n') {
        onNewNote()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onNewNote])

  return (
    <div className="flex h-full flex-col">
      <header
        className={`drag flex h-16 shrink-0 items-center gap-3 border-b border-border pr-5 ${
          (expanded || !sidebarVisible) && isMac ? 'pl-20' : 'pl-3'
        }`}
      >
        <div className="flex items-center gap-1">
          {!sidebarVisible && !expanded && (
            <Tooltip label="Mostrar sidebar" shortcut="Mod+/" align="start">
              <button
                className={iconBtn}
                aria-label="Alternar sidebar"
                aria-pressed={false}
                onClick={onToggleSidebar}
              >
                <SidebarSimpleIcon size={20} />
              </button>
            </Tooltip>
          )}
          {expanded && <ExpandButton expanded={expanded} onToggle={onToggleExpand} />}
          <NavButtons {...nav} />
        </div>
        <ViewIcon size={20} className="shrink-0 text-agent-300" />
        <h2 className="truncate text-[17px] font-semibold">{label}</h2>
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
      </header>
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
