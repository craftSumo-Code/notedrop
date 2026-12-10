import { useState } from 'react'
import {
  CaretDownIcon,
  CaretRightIcon,
  DropIcon,
  StarIcon,
  NotebookIcon,
  TrashIcon,
  PlusIcon
} from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import type { Notebook, Tag } from '../../../shared/types'
import { childrenOf } from '../lib/notebooks'
import NewNotebookDialog from './NewNotebookDialog'

const tagColors = ['bg-accent-500', 'bg-red', 'bg-yellow', 'bg-green']

type ItemProps = {
  icon?: Icon
  dot?: string
  label: string
  count: number
  selected: boolean
  onClick: () => void
}

function Item({
  icon: IconCmp,
  dot,
  label,
  count,
  selected,
  onClick
}: ItemProps): React.JSX.Element {
  return (
    <button
      onClick={onClick}
      data-selected={selected}
      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-fg
        hover:bg-row-hover active:bg-row-active
        data-[selected=true]:bg-row-selected data-[selected=true]:text-row-selected-fg
        focus-visible:outline-2 focus-visible:outline-focus"
    >
      {IconCmp ? (
        <IconCmp className="shrink-0 text-muted in-data-[selected=true]:text-row-selected-fg" />
      ) : (
        <span className="flex size-4 shrink-0 items-center justify-center">
          <span className={`size-2 rounded-full ${dot}`} />
        </span>
      )}
      <span className="flex-1 truncate">{label}</span>
      <span aria-hidden="true" className="text-xs text-faint">
        {count}
      </span>
    </button>
  )
}

type SectionProps = {
  title: string
  addTitle: string
  onAdd: () => void
}

function Section({ title, addTitle, onAdd }: SectionProps): React.JSX.Element {
  return (
    <div className="mt-4 mb-1 flex items-center px-2 text-[10px] font-semibold tracking-wider text-faint">
      <span className="flex-1">{title}</span>
      <button
        type="button"
        title={addTitle}
        onClick={onAdd}
        className="rounded hover:text-fg focus-visible:outline-2 focus-visible:outline-focus"
      >
        <PlusIcon size={12} />
      </button>
    </div>
  )
}

type NameInputProps = {
  label: string
  onSubmit: (name: string) => Promise<boolean>
  onClose: () => void
}

function NameInput({ label, onSubmit, onClose }: NameInputProps): React.JSX.Element {
  const handleKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>): Promise<void> => {
    if (e.key === 'Escape') {
      onClose()
      return
    }
    if (e.key !== 'Enter') {
      return
    }

    const name = e.currentTarget.value
    if (await onSubmit(name)) {
      onClose()
    }
  }

  return (
    <input
      autoFocus
      aria-label={label}
      placeholder="Nombre"
      onKeyDown={handleKeyDown}
      className="w-full rounded-md border border-border bg-surface px-2 py-1 text-sm text-fg outline-none focus:border-focus"
    />
  )
}

type Adding = { kind: 'notebook'; parentId: string | null } | { kind: 'tag' } | null

type NotebookNodeProps = {
  notebook: Notebook
  notebooks: Notebook[]
  depth: number
  counts: Record<string, number>
  selected: string
  open: Set<string>
  onToggle: (id: string) => void
  onSelect: (key: string) => void
  onAddChild: (id: string) => void
}

function NotebookNode(props: NotebookNodeProps): React.JSX.Element {
  const { notebook, notebooks, depth, counts, selected, open } = props
  const children = childrenOf(notebooks, notebook.id)
  const isOpen = open.has(notebook.id)
  const Caret = isOpen ? CaretDownIcon : CaretRightIcon

  return (
    <>
      <div className="group flex items-center" style={{ paddingLeft: depth * 12 }}>
        {children.length > 0 ? (
          <button
            type="button"
            aria-label={`${isOpen ? 'Cerrar' : 'Abrir'} ${notebook.name}`}
            aria-expanded={isOpen}
            onClick={() => props.onToggle(notebook.id)}
            className="flex size-4 shrink-0 items-center justify-center rounded text-faint
              hover:text-fg focus-visible:outline-2 focus-visible:outline-focus"
          >
            <Caret size={10} weight="bold" />
          </button>
        ) : (
          <span className="size-4 shrink-0" />
        )}
        <div className="min-w-0 flex-1">
          <Item
            icon={NotebookIcon}
            label={notebook.name}
            count={counts[notebook.id] ?? 0}
            selected={selected === notebook.id}
            onClick={() => props.onSelect(notebook.id)}
          />
        </div>
        <button
          type="button"
          title={`Crear notebook en ${notebook.name}`}
          onClick={() => props.onAddChild(notebook.id)}
          className="flex size-4 shrink-0 items-center justify-center rounded text-faint opacity-0
            group-hover:opacity-100 hover:text-fg focus-visible:opacity-100
            focus-visible:outline-2 focus-visible:outline-focus"
        >
          <PlusIcon size={10} />
        </button>
      </div>
      {isOpen &&
        children.map((child) => (
          <NotebookNode key={child.id} {...props} notebook={child} depth={depth + 1} />
        ))}
    </>
  )
}

type Props = {
  notebooks: Notebook[]
  tags: Tag[]
  counts: Record<string, number>
  selected: string
  onSelect: (key: string) => void
  onCreateNotebook: (name: string, parentId?: string) => Promise<boolean>
  onCreateTag: (name: string) => Promise<boolean>
}

export default function Sidebar({
  notebooks,
  tags,
  counts,
  selected,
  onSelect,
  onCreateNotebook,
  onCreateTag
}: Props): React.JSX.Element {
  const [adding, setAdding] = useState<Adding>(null)
  const [open, setOpen] = useState<Set<string>>(new Set())

  const setOpenFor = (id: string, value: boolean): void => {
    setOpen((current) => {
      const next = new Set(current)
      if (value) {
        next.add(id)
      } else {
        next.delete(id)
      }
      return next
    })
  }

  const handleCreateNotebook = async (name: string, parentId: string | null): Promise<boolean> => {
    const created = await onCreateNotebook(name, parentId ?? undefined)
    if (created && parentId) {
      setOpenFor(parentId, true)
    }
    return created
  }

  const addingParentId = adding?.kind === 'notebook' ? adding.parentId : undefined

  return (
    <nav className="flex flex-col gap-0.5">
      <Item
        icon={DropIcon}
        label="Todas las notas"
        count={counts.all}
        selected={selected === 'all'}
        onClick={() => onSelect('all')}
      />
      <Item
        icon={StarIcon}
        label="Favoritas"
        count={counts.favorites}
        selected={selected === 'favorites'}
        onClick={() => onSelect('favorites')}
      />

      <Section
        title="NOTEBOOKS"
        addTitle="Nuevo notebook"
        onAdd={() => setAdding({ kind: 'notebook', parentId: null })}
      />
      {childrenOf(notebooks, null).map((nb) => (
        <NotebookNode
          key={nb.id}
          notebook={nb}
          notebooks={notebooks}
          depth={0}
          counts={counts}
          selected={selected}
          open={open}
          onToggle={(id) => setOpenFor(id, !open.has(id))}
          onSelect={onSelect}
          onAddChild={(id) => setAdding({ kind: 'notebook', parentId: id })}
        />
      ))}

      <div className="h-3" />
      <Item
        icon={TrashIcon}
        label="Papelera"
        count={counts.trash}
        selected={selected === 'trash'}
        onClick={() => onSelect('trash')}
      />

      <Section
        title="ETIQUETAS"
        addTitle="Nueva etiqueta"
        onAdd={() => setAdding({ kind: 'tag' })}
      />
      {adding?.kind === 'tag' && (
        <NameInput
          label="Nombre de la etiqueta"
          onSubmit={onCreateTag}
          onClose={() => setAdding(null)}
        />
      )}
      {tags.map((t, i) => (
        <Item
          key={t.id}
          dot={tagColors[i % tagColors.length]}
          label={t.name}
          count={counts[t.id] ?? 0}
          selected={selected === t.id}
          onClick={() => onSelect(t.id)}
        />
      ))}

      {addingParentId !== undefined && (
        <NewNotebookDialog
          parentName={notebooks.find((nb) => nb.id === addingParentId)?.name}
          onCreate={(name) => handleCreateNotebook(name, addingParentId)}
          onClose={() => setAdding(null)}
        />
      )}
    </nav>
  )
}
