import { useState } from 'react'
import {
  BookOpenIcon,
  CaretDownIcon,
  CaretRightIcon,
  FileTextIcon,
  PlusCircleIcon,
  StarIcon,
  TrashIcon
} from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import type { Notebook, Tag } from '../../../shared/types'
import { childrenOf } from '../lib/notebooks'
import { notebookIcon } from '../lib/notebookIcons'
import type { SidebarSections } from '../lib/sidebarSections'
import ContextMenu from './ContextMenu'
import MoveNotebookDialog from './MoveNotebookDialog'
import NewNotebookDialog from './NewNotebookDialog'
import NotebookIcon from './NotebookIcon'
import StatusIcon from './StatusIcon'
import { listedStatuses, statusKey, statusLabels } from '../lib/status'

const tagColors = ['bg-accent-500', 'bg-red', 'bg-yellow', 'bg-green']

type ItemProps = {
  icon?: Icon
  iconNode?: React.ReactNode
  dot?: string
  label: string
  count: number
  selected: boolean
  indent?: number
  onClick: () => void
}

function Item({
  icon: IconCmp,
  iconNode,
  dot,
  label,
  count,
  selected,
  indent = 19,
  onClick
}: ItemProps): React.JSX.Element {
  return (
    <button
      onClick={onClick}
      data-selected={selected}
      style={{ paddingLeft: indent }}
      className="flex h-row w-full items-center gap-1.5 pr-4 text-left text-sm text-fg
        hover:bg-row-hover active:bg-row-active
        data-[selected=true]:bg-row-selected data-[selected=true]:text-row-selected-fg
        focus-visible:outline-2 focus-visible:outline-focus"
    >
      {iconNode ? (
        <span className="flex size-4 shrink-0 items-center justify-center">{iconNode}</span>
      ) : IconCmp ? (
        <IconCmp
          size={16}
          className="shrink-0 text-muted in-data-[selected=true]:text-row-selected-fg"
        />
      ) : (
        <span className="flex size-4 shrink-0 items-center justify-center">
          <span className={`size-2 rounded-full ${dot}`} />
        </span>
      )}
      <span className="flex-1 truncate">{label}</span>
      <span aria-hidden="true" className="text-2xs text-faint group-hover:invisible">
        {count}
      </span>
    </button>
  )
}

/** Expand/collapse caret shared by notebooks and sidebar sections. */
function DisclosureCaret({ open }: { open: boolean }): React.JSX.Element {
  const Caret = open ? CaretDownIcon : CaretRightIcon
  return <Caret size={10} weight="bold" />
}

type SectionProps = {
  title: string
  addTitle?: string
  onAdd?: () => void
  open?: boolean
  onToggle?: () => void
}

function Section({ title, addTitle, onAdd, open, onToggle }: SectionProps): React.JSX.Element {
  return (
    <div className="flex h-row items-center pr-4 pl-[17px] text-13 text-faint">
      <span className="flex-1">{title}</span>
      {onAdd && (
        <button
          type="button"
          title={addTitle}
          onClick={onAdd}
          className="rounded hover:text-fg focus-visible:outline-2 focus-visible:outline-focus"
        >
          <PlusCircleIcon size={14} />
        </button>
      )}
      {onToggle && (
        <button
          type="button"
          aria-label={`${open ? 'Ocultar' : 'Mostrar'} ${title}`}
          aria-expanded={open}
          onClick={onToggle}
          className="flex size-4 items-center justify-center rounded hover:text-fg
            focus-visible:outline-2 focus-visible:outline-focus"
        >
          <DisclosureCaret open={!!open} />
        </button>
      )}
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
      className="mx-3 my-1 h-input w-[calc(100%-24px)] rounded-md border border-border bg-surface px-2 text-sm text-fg outline-none focus:border-focus"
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
  onEnter: (id: string) => void
  onMenu: (id: string, position: { x: number; y: number }) => void
}

function NotebookNode(props: NotebookNodeProps): React.JSX.Element {
  const { notebook, notebooks, depth, counts, selected, open } = props
  const children = childrenOf(notebooks, notebook.id)
  const isOpen = open.has(notebook.id)

  return (
    <>
      <div
        className="group relative flex items-center"
        onContextMenu={(e) => {
          e.preventDefault()
          props.onMenu(notebook.id, { x: e.clientX, y: e.clientY })
        }}
      >
        {children.length > 0 && (
          <button
            type="button"
            aria-label={`${isOpen ? 'Cerrar' : 'Abrir'} ${notebook.name}`}
            aria-expanded={isOpen}
            onClick={() => props.onToggle(notebook.id)}
            style={{ left: 13 + depth * 14 }}
            className="absolute z-10 flex size-4 items-center justify-center rounded text-faint
              hover:text-fg focus-visible:outline-2 focus-visible:outline-focus"
          >
            <DisclosureCaret open={isOpen} />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <Item
            icon={notebookIcon(notebook.icon)}
            indent={33 + depth * 14}
            label={notebook.name}
            count={counts[notebook.id] ?? 0}
            selected={selected === notebook.id}
            onClick={() => props.onSelect(notebook.id)}
          />
        </div>
        <button
          type="button"
          aria-label={`Entrar a ${notebook.name}`}
          onClick={() => props.onEnter(notebook.id)}
          className="absolute right-3 flex h-chip items-center gap-0.5 rounded-full border border-border bg-bg
            px-2 text-2xs text-muted opacity-0 group-hover:opacity-100 hover:text-fg
            focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-focus"
        >
          Detalle
          <CaretRightIcon size={8} weight="bold" />
        </button>
      </div>
      {isOpen &&
        children.map((child) => (
          <NotebookNode key={child.id} {...props} notebook={child} depth={depth + 1} />
        ))}
    </>
  )
}

type BreadcrumbProps = {
  path: Notebook[]
  onRoot: () => void
  onEnter: (id: string) => void
}

function Breadcrumb({ path, onRoot, onEnter }: BreadcrumbProps): React.JSX.Element {
  const current = path[path.length - 1]

  return (
    <nav
      aria-label="Ubicación"
      className="flex h-row shrink-0 items-center gap-2 border-b border-border pr-4 pl-[17px] text-sm text-fg"
    >
      <button
        type="button"
        aria-label="Volver a todos los notebooks"
        title="Volver a todos los notebooks"
        onClick={onRoot}
        className="rounded text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-focus"
      >
        <BookOpenIcon size={16} />
      </button>
      {path.slice(0, -1).map((nb) => (
        <span key={nb.id} className="flex min-w-0 items-center gap-1">
          <CaretRightIcon size={10} className="shrink-0 text-faint" />
          <button
            type="button"
            onClick={() => onEnter(nb.id)}
            className="truncate rounded text-xs text-muted hover:text-fg
              focus-visible:outline-2 focus-visible:outline-focus"
          >
            {nb.name}
          </button>
        </span>
      ))}
      <CaretRightIcon size={10} className="shrink-0 text-faint" />
      <NotebookIcon icon={current.icon} size={14} className="shrink-0 text-muted" />
      <span className="truncate">{current.name}</span>
    </nav>
  )
}

function pathTo(notebooks: Notebook[], id: string | null): Notebook[] {
  const path: Notebook[] = []
  let current = notebooks.find((nb) => nb.id === id)
  while (current) {
    path.unshift(current)
    const parentId = current.parentId
    current = notebooks.find((nb) => nb.id === parentId)
  }
  return path
}

type Props = {
  notebooks: Notebook[]
  tags: Tag[]
  counts: Record<string, number>
  selected: string
  openState: SidebarSections
  onOpenStateChange: React.Dispatch<React.SetStateAction<SidebarSections>>
  onSelect: (key: string) => void
  onCreateNotebook: (
    name: string,
    parentId?: string,
    templateId?: string,
    onNewTags?: () => void
  ) => Promise<boolean>
  onMoveNotebook: (id: string, parentId: string | null) => Promise<boolean>
  onCreateTag: (name: string) => Promise<boolean>
}

export default function Sidebar({
  notebooks,
  tags,
  counts,
  selected,
  openState,
  onOpenStateChange,
  onSelect,
  onCreateNotebook,
  onMoveNotebook,
  onCreateTag
}: Props): React.JSX.Element {
  const [adding, setAdding] = useState<Adding>(null)
  const [root, setRoot] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null)
  const [moving, setMoving] = useState<string | null>(null)
  const path = pathTo(notebooks, root)
  const current = path[path.length - 1]
  const open = new Set(openState.expanded)

  const toggle = (id: string): void => {
    onOpenStateChange((state) => ({
      ...state,
      expanded: state.expanded.includes(id)
        ? state.expanded.filter((other) => other !== id)
        : [...state.expanded, id]
    }))
  }

  const toggleSection = (section: 'notebooks' | 'status' | 'tags'): void => {
    onOpenStateChange((state) => ({ ...state, [section]: !state[section] }))
  }

  const showSection = (section: 'notebooks' | 'status' | 'tags'): void => {
    onOpenStateChange((state) => ({ ...state, [section]: true }))
  }

  const enter = (id: string): void => {
    setRoot(id)
    onSelect(id)
  }

  const createTag = async (name: string): Promise<boolean> => {
    const created = await onCreateTag(name)
    if (created) {
      showSection('tags')
    }
    return created
  }

  const createNotebook = async (
    name: string,
    parentId?: string,
    templateId?: string
  ): Promise<boolean> => {
    const created = await onCreateNotebook(name, parentId, templateId, () => showSection('tags'))
    if (created) {
      showSection('notebooks')
    }
    return created
  }

  const moveNotebook = async (id: string, parentId: string | null): Promise<boolean> => {
    const moved = await onMoveNotebook(id, parentId)
    if (moved && parentId) {
      // Show the notebook in its new place
      const parents = pathTo(notebooks, parentId).map((nb) => nb.id)
      onOpenStateChange((state) => ({
        ...state,
        expanded: [...new Set([...state.expanded, ...parents])]
      }))
    }
    return moved
  }

  const menuNotebook = notebooks.find((nb) => nb.id === menu?.id)
  const movingNotebook = notebooks.find((nb) => nb.id === moving)
  const addingParentId = adding?.kind === 'notebook' ? adding.parentId : undefined

  return (
    <nav className="flex flex-col">
      {current ? (
        <>
          <Breadcrumb path={path} onRoot={() => setRoot(null)} onEnter={enter} />
          <Item
            icon={FileTextIcon}
            label="Todas las notas"
            count={counts[current.id] ?? 0}
            selected={selected === current.id}
            onClick={() => onSelect(current.id)}
          />
        </>
      ) : (
        <>
          <Item
            icon={FileTextIcon}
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
        </>
      )}

      <Section
        title="Notebooks"
        addTitle={current ? `Nuevo notebook en ${current.name}` : 'Nuevo notebook'}
        onAdd={() => setAdding({ kind: 'notebook', parentId: current?.id ?? null })}
        open={openState.notebooks}
        onToggle={() => toggleSection('notebooks')}
      />
      {openState.notebooks &&
        childrenOf(notebooks, current?.id ?? null).map((nb) => (
          <NotebookNode
            key={nb.id}
            notebook={nb}
            notebooks={notebooks}
            depth={0}
            counts={counts}
            selected={selected}
            open={open}
            onToggle={toggle}
            onSelect={onSelect}
            onEnter={enter}
            onMenu={(id, position) => setMenu({ id, ...position })}
          />
        ))}
      {menu && menuNotebook && (
        <div>
          <ContextMenu
            label={`Acciones de ${menuNotebook.name}`}
            position={menu}
            entries={[{ label: 'Mover notebook…', onSelect: () => setMoving(menu.id) }]}
            onClose={() => setMenu(null)}
          />
        </div>
      )}

      <Section title="Estado" open={openState.status} onToggle={() => toggleSection('status')} />
      {openState.status &&
        listedStatuses.map((status) => (
          <Item
            key={status}
            iconNode={<StatusIcon status={status} />}
            label={statusLabels[status]}
            count={counts[statusKey(status)] ?? 0}
            selected={selected === statusKey(status)}
            onClick={() => onSelect(statusKey(status))}
          />
        ))}

      <Section
        title="Etiquetas"
        addTitle="Nueva etiqueta"
        onAdd={() => setAdding({ kind: 'tag' })}
        open={openState.tags}
        onToggle={() => toggleSection('tags')}
      />
      {adding?.kind === 'tag' && (
        <NameInput
          label="Nombre de la etiqueta"
          onSubmit={createTag}
          onClose={() => setAdding(null)}
        />
      )}
      {openState.tags &&
        tags.map((t, i) => (
          <Item
            key={t.id}
            dot={tagColors[i % tagColors.length]}
            label={t.name}
            count={counts[t.id] ?? 0}
            selected={selected === t.id}
            onClick={() => onSelect(t.id)}
          />
        ))}

      {!current && (
        <>
          <Item
            icon={TrashIcon}
            label="Papelera"
            count={counts.trash}
            selected={selected === 'trash'}
            onClick={() => onSelect('trash')}
          />
        </>
      )}

      {movingNotebook && (
        <MoveNotebookDialog
          notebook={movingNotebook}
          notebooks={notebooks}
          onMove={(parentId) => moveNotebook(movingNotebook.id, parentId)}
          onClose={() => setMoving(null)}
        />
      )}

      {addingParentId !== undefined && (
        <NewNotebookDialog
          parentName={notebooks.find((nb) => nb.id === addingParentId)?.name}
          onCreate={(name, templateId) =>
            createNotebook(name, addingParentId ?? undefined, templateId)
          }
          onClose={() => setAdding(null)}
        />
      )}
    </nav>
  )
}
