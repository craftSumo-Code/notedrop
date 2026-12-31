import { useLayoutEffect, useRef, useState } from 'react'
import { DotsThreeIcon, PlusIcon } from '@phosphor-icons/react'
import type { Note, Notebook, NoteStatus } from '../../../shared/types'
import { boardColumns, cardsIn, moveTargets } from '../lib/board'
import type { BoardColumn } from '../lib/board'
import { notebookIcon } from '../lib/notebookIcons'
import ContextMenu from './ContextMenu'
import PanelHeader from './PanelHeader'
import type { PanelProps } from './PanelHeader'
import StatusIcon from './StatusIcon'
import TaskProgress from './TaskProgress'
import ViewToggle from './ViewToggle'

// --spacing-menu
const MENU_WIDTH = 246

type CardProps = {
  note: Note
  /** Name of the notebook it is in, when it is not the one of the board. */
  notebook?: string
  dragged: boolean
  onOpen: () => void
  onMove: (status: NoteStatus) => void
  onDragStart: () => void
  onDragEnd: () => void
}

function Card({
  note,
  notebook,
  dragged,
  onOpen,
  onMove,
  onDragStart,
  onDragEnd
}: CardProps): React.JSX.Element {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const title = note.title || 'Sin título'

  const toggleMenu = (e: React.MouseEvent<HTMLButtonElement>): void => {
    // Placed on the window: the column would cut it off
    const { right, bottom } = e.currentTarget.getBoundingClientRect()
    setMenu(menu ? null : { x: Math.max(0, right - MENU_WIDTH), y: bottom + 4 })
  }

  return (
    <li
      // Its open menu is inside: dragging from it must not take the card
      draggable={menu === null}
      data-dragged={dragged}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move'
        // Its own type, so that it can't be dropped as text in a field
        e.dataTransfer.setData('application/x-notedrop-note', note.id)
        onDragStart()
      }}
      onDragEnd={onDragEnd}
      className="group relative rounded-lg border border-border bg-bg hover:border-faint
        data-[dragged=true]:opacity-40"
    >
      <button
        type="button"
        data-card={note.id}
        onClick={onOpen}
        className="flex w-full flex-col gap-1.5 rounded-lg p-3 text-left focus-visible:outline-2
          focus-visible:outline-focus"
      >
        <span className="pr-6 text-13 font-semibold break-words text-fg">{title}</span>
        {notebook && <span className="truncate text-xs text-muted">{notebook}</span>}
        <TaskProgress body={note.body} />
        {note.tags.length > 0 && (
          <span className="flex flex-wrap gap-1">
            {note.tags.map((tag) => (
              <span
                key={tag.id}
                className="max-w-full truncate rounded-full border border-border px-2 text-2xs text-muted"
              >
                {tag.name}
              </span>
            ))}
          </span>
        )}
      </button>
      <div className="absolute top-2 right-2">
        <button
          type="button"
          aria-label={`Mover ${title}`}
          aria-haspopup="menu"
          aria-expanded={menu !== null}
          onClick={toggleMenu}
          className="flex size-6 items-center justify-center rounded text-muted opacity-0
            group-hover:opacity-100 hover:bg-row-hover hover:text-fg aria-expanded:opacity-100
            focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-focus"
        >
          <DotsThreeIcon size={16} weight="bold" />
        </button>
        {menu && (
          <ContextMenu
            label={`Mover ${title}`}
            position={menu}
            entries={moveTargets(note.status).map(({ status, label }) => ({
              label: `Mover a ${label}`,
              onSelect: () => onMove(status)
            }))}
            onClose={() => setMenu(null)}
          />
        )}
      </div>
    </li>
  )
}

type AddCardProps = { column: string; onAdd: (title: string) => Promise<boolean> }

function AddCard({ column, onAdd }: AddCardProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const escaped = useRef(false)

  // Escape goes back to the button, for the keyboard
  useLayoutEffect(() => {
    if (!open && escaped.current) buttonRef.current?.focus()
    escaped.current = false
  }, [open])

  const close = (): void => {
    setOpen(false)
    setTitle('')
    setFailed(false)
  }

  const handleKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>): Promise<void> => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') {
      e.preventDefault()
      escaped.current = true
      close()
      return
    }
    if (e.key !== 'Enter' || saving || !title.trim()) return

    setSaving(true)
    const added = await onAdd(title.trim())
    setSaving(false)
    setFailed(!added)
    // It stays open, ready for the next one
    if (added) setTitle('')
  }

  if (!open) {
    return (
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Agregar tarjeta en ${column}`}
        onClick={() => setOpen(true)}
        className="flex h-8 w-full items-center gap-1.5 rounded-md px-2 text-13 text-muted
          hover:bg-row-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-focus"
      >
        <PlusIcon size={14} weight="bold" />
        Agregar tarjeta
      </button>
    )
  }

  return (
    <>
      <input
        autoFocus
        aria-label={`Título de la tarjeta en ${column}`}
        placeholder="Título y Enter"
        value={title}
        readOnly={saving}
        onChange={(e) => {
          setTitle(e.target.value)
          setFailed(false)
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          if (!title.trim()) close()
        }}
        className="h-input w-full rounded-md border border-border bg-bg px-2 text-13 text-fg outline-none
          placeholder:text-faint focus:border-focus"
      />
      {failed && (
        <p role="alert" className="mt-1 text-xs text-red">
          No se pudo agregar la tarjeta.
        </p>
      )}
    </>
  )
}

type ColumnProps = {
  column: BoardColumn
  count: number
  /** A card is being dragged and can be dropped here. */
  accepts: boolean
  onDrop: () => void
  onAdd: (title: string) => Promise<boolean>
  children: React.ReactNode
}

function Column({
  column: { status, label },
  count,
  accepts,
  onDrop,
  onAdd,
  children
}: ColumnProps): React.JSX.Element {
  const [over, setOver] = useState(false)

  return (
    <section
      aria-label={label}
      data-over={over && accepts}
      onDragOver={(e) => {
        if (!accepts) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        setOver(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false)
      }}
      onDrop={(e) => {
        setOver(false)
        if (!accepts) return
        e.preventDefault()
        onDrop()
      }}
      className="flex min-w-40 flex-1 basis-0 flex-col rounded-xl border border-border bg-surface
        data-[over=true]:border-focus data-[over=true]:bg-row-selected"
    >
      <h3 className="flex shrink-0 items-center gap-1.5 px-3 py-2.5 text-13 font-semibold">
        <StatusIcon status={status} size={14} />
        <span className="truncate">{label}</span>
        <span className="font-normal text-faint">{count}</span>
      </h3>
      <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 py-0.5">{children}</ul>
      <div className="shrink-0 p-2">
        <AddCard column={label} onAdd={onAdd} />
      </div>
    </section>
  )
}

type Props = PanelProps & {
  notebook: Notebook
  /** Those of the notebook and of the ones inside it. */
  notes: Note[]
  onOpenNote: (id: string) => void
  /** Both return whether it worked. */
  onMoveCard: (id: string, status: NoteStatus) => Promise<boolean>
  onAddCard: (title: string, status: NoteStatus) => Promise<boolean>
  onShowList: () => void
}

export default function Board({
  notebook,
  notes,
  onOpenNote,
  onMoveCard,
  onAddCard,
  onShowList,
  ...panel
}: Props): React.JSX.Element {
  const boardRef = useRef<HTMLDivElement>(null)
  const movedFromMenu = useRef<string | null>(null)
  const [dragged, setDragged] = useState<Note | null>(null)
  const [failed, setFailed] = useState(false)

  // The card is drawn again in its new column, and would lose the focus
  useLayoutEffect(() => {
    const id = movedFromMenu.current
    if (id === null) return
    movedFromMenu.current = null
    boardRef.current?.querySelector<HTMLElement>(`[data-card="${id}"]`)?.focus()
  }, [notes])

  const move = async (id: string, status: NoteStatus): Promise<void> => {
    const moved = await onMoveCard(id, status)
    // Otherwise it would take the focus when something else changes
    if (!moved) movedFromMenu.current = null
    setFailed(!moved)
  }

  return (
    <div className="flex h-full flex-col">
      <PanelHeader
        title={notebook.name}
        icon={notebookIcon(notebook.icon)}
        iconClass="text-accent-300"
        {...panel}
      >
        <div className="ml-auto">
          <ViewToggle board onChange={onShowList} />
        </div>
      </PanelHeader>

      {failed && (
        <p role="alert" className="px-4 pt-3 text-13 text-red">
          No se pudo mover la tarjeta.
        </p>
      )}

      <div ref={boardRef} className="flex min-h-0 flex-1 gap-3 overflow-x-auto p-4">
        {boardColumns.map((column) => {
          const cards = cardsIn(notes, column.status)
          return (
            <Column
              key={column.status}
              column={column}
              count={cards.length}
              accepts={dragged !== null && dragged.status !== column.status}
              onDrop={() => {
                if (dragged) move(dragged.id, column.status)
                // The card leaves its column, so it may not tell that the drag ended
                setDragged(null)
              }}
              onAdd={(title) => onAddCard(title, column.status)}
            >
              {cards.map((note) => (
                <Card
                  key={note.id}
                  note={note}
                  notebook={note.notebookId === notebook.id ? undefined : note.notebook}
                  dragged={dragged?.id === note.id}
                  onOpen={() => onOpenNote(note.id)}
                  onMove={(status) => {
                    movedFromMenu.current = note.id
                    move(note.id, status)
                  }}
                  onDragStart={() => setDragged(note)}
                  onDragEnd={() => setDragged(null)}
                />
              ))}
            </Column>
          )
        })}
      </div>
    </div>
  )
}
