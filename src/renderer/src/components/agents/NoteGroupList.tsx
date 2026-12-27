import { useState } from 'react'
import { CaretDownIcon, CaretUpIcon, FileTextIcon } from '@phosphor-icons/react'
import type { AgentRequest, Note, Notebook } from '../../../../shared/types'
import { toggled } from '../../lib/agentViews'
import type { NoteGroup } from '../../lib/agentViews'
import { pathTo } from '../../lib/notebooks'
import NotebookIcon from '../NotebookIcon'

type Props = {
  /** Already filtered: every request of every group is shown. */
  groups: NoteGroup[]
  notebooks: Notebook[]
  onOpenNote: (note: Note) => void
  /** Content of the row, which unfolds its detail when pressed. */
  renderRow: (request: AgentRequest) => React.ReactNode
  renderDetail: (request: AgentRequest) => React.ReactNode
  /** Shows the details until each one is folded, instead of the other way around. */
  startUnfolded?: boolean
  /** Always shown under the row. */
  renderBelow?: (request: AgentRequest) => React.ReactNode
}

/** Requests under their note, joined to it by a thin line that ends curving into the last one. */
export default function NoteGroupList({
  groups,
  notebooks,
  onOpenNote,
  renderRow,
  renderDetail,
  startUnfolded = false,
  renderBelow
}: Props): React.JSX.Element {
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set())
  const [switched, setSwitched] = useState<ReadonlySet<string>>(new Set())

  return (
    <ul className="flex flex-col gap-3.5">
      {groups.map(({ note, requests }) => {
        const title = note.title || 'Sin título'
        const open = !folded.has(note.id)
        const path = pathTo(notebooks, note.notebookId)
        const Caret = open ? CaretUpIcon : CaretDownIcon

        return (
          <li key={note.id} aria-label={title}>
            {/* The caret covers the whole header; only the name sits above it */}
            <div className="relative flex h-11 items-center gap-3.5 rounded-2xl px-3 hover:bg-row-hover">
              <FileTextIcon size={17} className="shrink-0 text-muted" />
              <h3 className="min-w-0 text-base font-semibold text-strong">
                <button
                  type="button"
                  onClick={() => onOpenNote(note)}
                  className="relative z-10 block max-w-full truncate rounded hover:underline
                    focus-visible:outline-2 focus-visible:outline-focus"
                >
                  {title}
                </button>
              </h3>
              <span className="flex min-w-0 flex-1 items-center gap-1.5 text-13 text-muted">
                <NotebookIcon icon={path.at(-1)?.icon ?? null} size={14} className="shrink-0" />
                <span className="truncate">
                  {path.map((nb) => nb.name).join(' › ') || note.notebook}
                </span>
              </span>
              <button
                type="button"
                aria-label={`${open ? 'Plegar' : 'Desplegar'} ${title}`}
                aria-expanded={open}
                onClick={() => setFolded((ids) => toggled(ids, note.id))}
                className="shrink-0 text-fg outline-none after:absolute after:inset-0 after:rounded-2xl
                  focus-visible:after:outline-2 focus-visible:after:outline-focus"
              >
                <Caret size={18} weight="regular" />
              </button>
            </div>
            {open && (
              <ul className="pt-0.5">
                {requests.map((request, i) => {
                  const last = i === requests.length - 1
                  const expanded = switched.has(request.id) !== startUnfolded

                  return (
                    <li key={request.id} className="relative py-0.5 pl-[30px]">
                      <span
                        aria-hidden="true"
                        data-guide={last ? 'elbow' : 'line'}
                        className={
                          last
                            ? 'absolute top-0 left-5 h-5 w-3 rounded-bl-[9px] border-b border-l border-guide'
                            : 'absolute top-0 bottom-0 left-5 w-px bg-guide'
                        }
                      />
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => setSwitched((ids) => toggled(ids, request.id))}
                        className="flex h-9 w-full items-center gap-3.5 rounded-lg px-3 text-left text-sm
                          hover:bg-row-hover focus-visible:outline-2 focus-visible:outline-focus"
                      >
                        {renderRow(request)}
                      </button>
                      {expanded && (
                        <div className="pt-1 pr-3 pb-3 pl-[46px] text-13 leading-normal">
                          {renderDetail(request)}
                        </div>
                      )}
                      {renderBelow?.(request)}
                    </li>
                  )
                })}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}
