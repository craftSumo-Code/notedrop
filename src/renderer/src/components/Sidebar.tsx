import { useState } from 'react'
import {
  BookOpenIcon,
  CaretDownIcon,
  CaretRightIcon,
  CopySimpleIcon,
  FileTextIcon,
  MagnifyingGlassIcon,
  PlusCircleIcon,
  StarIcon,
  TrashIcon
} from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import type { Note, Notebook, Tag } from '../../../shared/types'
import { childrenOf, pathTo, searchTree } from '../lib/notebooks'
import { notebookIcon } from '../lib/notebookIcons'
import { searchByName } from '../lib/search'
import type { SidebarSections } from '../lib/sidebarSections'
import ContextMenu from './ContextMenu'
import DeleteNotebookDialog from './DeleteNotebookDialog'
import DeleteTagDialog from './DeleteTagDialog'
import MoveNotebookDialog from './MoveNotebookDialog'
import NewNotebookDialog from './NewNotebookDialog'
import NotebookIcon from './NotebookIcon'
import RenameDialog from './RenameDialog'
import StatusIcon from './StatusIcon'
import { TEMPLATES_VIEW } from '../lib/templates'
import { listedStatuses, statusKey, statusLabels } from '../lib/status'

const tagColors = ['bg-accent-500', 'bg-red', 'bg-yellow', 'bg-green']

type MenuPosition = { x: number; y: number }

type ItemProps = {
  icon?: Icon
  iconNode?: React.ReactNode
  dot?: string
  label: string
  /** Notes in it; left out where there is nothing to count. */
  count?: number
  selected: boolean
  indent?: number
  onClick: () => void
  onMenu?: (position: MenuPosition) => void
}

function Item({
  icon: IconCmp,
  iconNode,
  dot,
  label,
  count,
  selected,
  indent = 19,
  onClick,
  onMenu
}: ItemProps): React.JSX.Element {
  return (
    <button
      onClick={onClick}
      onContextMenu={
        onMenu &&
        ((e) => {
          e.preventDefault()
          onMenu({ x: e.clientX, y: e.clientY })
        })
      }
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
      {count !== undefined && (
        <span aria-hidden="true" className="text-2xs text-faint group-hover:invisible">
          {count}
        </span>
      )}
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
  extra?: React.ReactNode
  open?: boolean
  onToggle?: () => void
  searching?: boolean
  onSearch?: () => void
}

function Section({
  title,
  addTitle,
  onAdd,
  extra,
  open,
  onToggle,
  searching,
  onSearch
}: SectionProps): React.JSX.Element {
  return (
    <div className="flex h-row items-center pr-4 pl-[17px] text-13 text-faint">
      <span className="flex-1">{title}</span>
      {extra && <span className="mr-1.5 flex">{extra}</span>}
      {onSearch && (
        <button
          type="button"
          aria-label={`Buscar en ${title}`}
          aria-expanded={searching}
          title={`Buscar en ${title}`}
          onClick={onSearch}
          className="mr-1.5 rounded hover:text-fg focus-visible:outline-2 focus-visible:outline-focus"
        >
          <MagnifyingGlassIcon size={14} />
        </button>
      )}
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

type SearchInputProps = {
  label: string
  value: string
  onChange: (value: string) => void
  onClose: () => void
}

function SearchInput({ label, value, onChange, onClose }: SearchInputProps): React.JSX.Element {
  return (
    <input
      autoFocus
      aria-label={label}
      placeholder="Buscar"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
          e.preventDefault()
          onClose()
        }
      }}
      className="mx-3 my-1 h-input w-[calc(100%-24px)] shrink-0 rounded-md border border-border bg-surface px-2 text-sm text-fg outline-none focus:border-focus"
    />
  )
}

function NoResults({ children }: { children: string }): React.JSX.Element {
  return <p className="py-1 pr-4 pl-[17px] text-xs text-faint">{children}</p>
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
  /** Without it the carets are hidden: what is open can't be changed. */
  onToggle?: (id: string) => void
  onSelect: (key: string) => void
  onEnter: (id: string) => void
  onMenu: (id: string, position: MenuPosition) => void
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
        {props.onToggle && children.length > 0 && (
          <button
            type="button"
            aria-label={`${isOpen ? 'Cerrar' : 'Abrir'} ${notebook.name}`}
            aria-expanded={isOpen}
            onClick={() => props.onToggle?.(notebook.id)}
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

type Props = {
  notes: Note[]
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
  ) => Promise<{ notebook: Notebook } | null>
  onMoveNotebook: (id: string, parentId: string | null) => Promise<boolean>
  onRenameNotebook: (id: string, name: string) => Promise<boolean>
  onDeleteNotebook: (id: string, notesTo?: string) => Promise<boolean>
  onCreateTag: (name: string) => Promise<boolean>
  onRenameTag: (id: string, name: string) => Promise<boolean>
  onDeleteTag: (id: string) => Promise<boolean>
  agentsButton: React.ReactNode
}

type Action = { kind: 'move' | 'rename' | 'delete'; id: string }

export default function Sidebar({
  notes,
  notebooks,
  tags,
  counts,
  selected,
  openState,
  onOpenStateChange,
  onSelect,
  onCreateNotebook,
  onMoveNotebook,
  onRenameNotebook,
  onDeleteNotebook,
  onCreateTag,
  onRenameTag,
  onDeleteTag,
  agentsButton
}: Props): React.JSX.Element {
  const [adding, setAdding] = useState<Adding>(null)
  const [root, setRoot] = useState<string | null>(null)
  // The open menu and dialog belong to a notebook or a tag: the id tells which
  const [menu, setMenu] = useState<({ id: string } & MenuPosition) | null>(null)
  const [action, setAction] = useState<Action | null>(null)
  // null while the search field is closed
  const [notebookQuery, setNotebookQuery] = useState<string | null>(null)
  const [tagQuery, setTagQuery] = useState<string | null>(null)
  const path = pathTo(notebooks, root)
  const current = path[path.length - 1]
  const filtering = !!notebookQuery?.trim()
  const listed = filtering
    ? searchTree(notebooks, notebookQuery ?? '', current?.id ?? null)
    : notebooks
  const topNotebooks = childrenOf(listed, current?.id ?? null)
  const open = new Set(filtering ? listed.map((nb) => nb.id) : openState.expanded)
  const listedTags = searchByName(tags, tagQuery ?? '')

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

  const expand = (ids: string[]): void => {
    onOpenStateChange((state) => ({
      ...state,
      expanded: [...new Set([...state.expanded, ...ids])]
    }))
  }

  const revealFound = (id: string): void => {
    if (filtering) {
      expand(
        pathTo(notebooks, id)
          .slice(0, -1)
          .map((nb) => nb.id)
      )
    }
  }

  const selectNotebook = (id: string): void => {
    revealFound(id)
    onSelect(id)
  }

  const goTo = (id: string | null): void => {
    setRoot(id)
    setNotebookQuery(null)
  }

  const enter = (id: string): void => {
    goTo(id)
    onSelect(id)
  }

  const createTag = async (name: string): Promise<boolean> => {
    const created = await onCreateTag(name)
    if (created) {
      showSection('tags')
      setTagQuery(null)
    }
    return created
  }

  const createNotebook = async (
    name: string,
    parentId?: string,
    templateId?: string
  ): Promise<boolean> => {
    const created = await onCreateNotebook(name, parentId, templateId, () => {
      showSection('tags')
      setTagQuery(null)
    })
    if (created) {
      showSection('notebooks')
      setNotebookQuery(null)
    }
    return created !== null
  }

  const moveNotebook = async (id: string, parentId: string | null): Promise<boolean> => {
    const moved = await onMoveNotebook(id, parentId)
    if (moved && parentId) {
      // Show the notebook in its new place
      expand(pathTo(notebooks, parentId).map((nb) => nb.id))
    }
    return moved
  }

  const menuNotebook = notebooks.find((nb) => nb.id === menu?.id)
  const menuTag = tags.find((t) => t.id === menu?.id)
  const actionNotebook = notebooks.find((nb) => nb.id === action?.id)
  const actionTag = tags.find((t) => t.id === action?.id)
  const closeAction = (): void => setAction(null)
  const addingParentId = adding?.kind === 'notebook' ? adding.parentId : undefined

  return (
    <nav className="flex flex-col">
      {current ? (
        <>
          <Breadcrumb path={path} onRoot={() => goTo(null)} onEnter={enter} />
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
            icon={CopySimpleIcon}
            label="Plantillas"
            selected={selected === TEMPLATES_VIEW}
            onClick={() => onSelect(TEMPLATES_VIEW)}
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
        extra={agentsButton}
        open={openState.notebooks || notebookQuery !== null}
        onToggle={() => {
          setNotebookQuery(null)
          // Shown only by the search: closing it is enough
          if (openState.notebooks || notebookQuery === null) toggleSection('notebooks')
        }}
        searching={notebookQuery !== null}
        onSearch={() => setNotebookQuery((query) => (query === null ? '' : null))}
      />
      {notebookQuery !== null && (
        <SearchInput
          label="Filtrar Notebooks"
          value={notebookQuery}
          onChange={setNotebookQuery}
          onClose={() => setNotebookQuery(null)}
        />
      )}
      {(openState.notebooks || notebookQuery !== null) &&
        topNotebooks.map((nb) => (
          <NotebookNode
            key={nb.id}
            notebook={nb}
            notebooks={listed}
            depth={0}
            counts={counts}
            selected={selected}
            open={open}
            onToggle={filtering ? undefined : toggle}
            onSelect={selectNotebook}
            onEnter={(id) => {
              revealFound(id)
              enter(id)
            }}
            onMenu={(id, position) => setMenu({ id, ...position })}
          />
        ))}
      {filtering && topNotebooks.length === 0 && <NoResults>Ningún notebook coincide</NoResults>}
      {menu && menuNotebook && (
        <div>
          <ContextMenu
            label={`Acciones de ${menuNotebook.name}`}
            position={menu}
            entries={[
              {
                label: 'Renombrar notebook…',
                onSelect: () => setAction({ kind: 'rename', id: menu.id })
              },
              {
                label: 'Mover notebook…',
                disabled: menuNotebook.inbox,
                onSelect: () => setAction({ kind: 'move', id: menu.id })
              },
              'separator',
              {
                label: 'Borrar notebook…',
                // New notes always need a notebook
                disabled: menuNotebook.inbox,
                onSelect: () => setAction({ kind: 'delete', id: menu.id })
              }
            ]}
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
        open={openState.tags || tagQuery !== null}
        onToggle={() => {
          setTagQuery(null)
          // Shown only by the search: closing it is enough
          if (openState.tags || tagQuery === null) toggleSection('tags')
        }}
        searching={tagQuery !== null}
        onSearch={() => setTagQuery((query) => (query === null ? '' : null))}
      />
      {tagQuery !== null && (
        <SearchInput
          label="Filtrar Etiquetas"
          value={tagQuery}
          onChange={setTagQuery}
          onClose={() => setTagQuery(null)}
        />
      )}
      {adding?.kind === 'tag' && (
        <NameInput
          label="Nombre de la etiqueta"
          onSubmit={createTag}
          onClose={() => setAdding(null)}
        />
      )}
      {(openState.tags || tagQuery !== null) &&
        listedTags.map((t) => (
          <Item
            key={t.id}
            dot={tagColors[tags.indexOf(t) % tagColors.length]}
            label={t.name}
            count={counts[t.id] ?? 0}
            selected={selected === t.id}
            onClick={() => onSelect(t.id)}
            onMenu={(position) => setMenu({ id: t.id, ...position })}
          />
        ))}
      {menu && menuTag && (
        <div>
          <ContextMenu
            label={`Acciones de ${menuTag.name}`}
            position={menu}
            entries={[
              {
                label: 'Renombrar etiqueta…',
                onSelect: () => setAction({ kind: 'rename', id: menu.id })
              },
              'separator',
              {
                label: 'Borrar etiqueta…',
                onSelect: () => setAction({ kind: 'delete', id: menu.id })
              }
            ]}
            onClose={() => setMenu(null)}
          />
        </div>
      )}
      {!!tagQuery?.trim() && listedTags.length === 0 && (
        <NoResults>Ninguna etiqueta coincide</NoResults>
      )}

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

      {action?.kind === 'move' && actionNotebook && (
        <MoveNotebookDialog
          notebook={actionNotebook}
          notebooks={notebooks}
          onMove={(parentId) => moveNotebook(actionNotebook.id, parentId)}
          onClose={closeAction}
        />
      )}

      {action?.kind === 'rename' && actionNotebook && (
        <RenameDialog
          label="Nombre del notebook"
          name={actionNotebook.name}
          failedMessage="No se pudo renombrar. Puede que ya haya un notebook con ese nombre en el mismo lugar."
          onRename={(name) => onRenameNotebook(actionNotebook.id, name)}
          onClose={closeAction}
        />
      )}

      {action?.kind === 'rename' && actionTag && (
        <RenameDialog
          label="Nombre de la etiqueta"
          name={actionTag.name}
          failedMessage="No se pudo renombrar. Puede que ya haya una etiqueta con ese nombre."
          onRename={(name) => onRenameTag(actionTag.id, name)}
          onClose={closeAction}
        />
      )}

      {action?.kind === 'delete' && actionNotebook && (
        <DeleteNotebookDialog
          notebook={actionNotebook}
          notebooks={notebooks}
          notes={notes.filter((n) => n.notebookId === actionNotebook.id)}
          onDelete={(notesTo) => onDeleteNotebook(actionNotebook.id, notesTo)}
          onClose={closeAction}
        />
      )}

      {action?.kind === 'delete' && actionTag && (
        <DeleteTagDialog
          tag={actionTag}
          noteCount={notes.filter((n) => n.tags.some((t) => t.id === actionTag.id)).length}
          onDelete={() => onDeleteTag(actionTag.id)}
          onClose={closeAction}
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
