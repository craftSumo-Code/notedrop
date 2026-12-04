import { useState } from 'react'
import { DropIcon, StarIcon, NotebookIcon, TrashIcon, PlusIcon } from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import type { Notebook } from '../../../shared/types'

const tags = [
  { id: 'electron', name: 'electron', color: 'bg-accent-500', count: 4 },
  { id: 'laravel', name: 'laravel', color: 'bg-red', count: 7 },
  { id: 'ideas-tag', name: 'ideas', color: 'bg-yellow', count: 3 },
  { id: 'todo', name: 'todo', color: 'bg-green', count: 5 }
]

type ItemProps = {
  icon?: Icon
  dot?: string
  label: string
  count?: number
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
      {count !== undefined && <span className="text-xs text-faint">{count}</span>}
    </button>
  )
}

type SectionProps = {
  title: string
  addTitle?: string
  onAdd?: () => void
}

function Section({ title, addTitle, onAdd }: SectionProps): React.JSX.Element {
  return (
    <div className="mt-4 mb-1 flex items-center px-2 text-[10px] font-semibold tracking-wider text-faint">
      <span className="flex-1">{title}</span>
      {onAdd ? (
        <button
          type="button"
          title={addTitle}
          onClick={onAdd}
          className="rounded hover:text-fg focus-visible:outline-2 focus-visible:outline-focus"
        >
          <PlusIcon size={12} />
        </button>
      ) : (
        <PlusIcon size={12} className="cursor-pointer hover:text-fg" />
      )}
    </div>
  )
}

type Props = {
  notebooks: Notebook[]
  selected: string
  onSelect: (key: string) => void
  onCreateNotebook: (name: string) => Promise<boolean>
}

export default function Sidebar({
  notebooks,
  selected,
  onSelect,
  onCreateNotebook
}: Props): React.JSX.Element {
  const [adding, setAdding] = useState(false)

  const handleKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>): Promise<void> => {
    if (e.key === 'Escape') {
      setAdding(false)
      return
    }
    if (e.key !== 'Enter') {
      return
    }

    const name = e.currentTarget.value
    if (await onCreateNotebook(name)) {
      setAdding(false)
    }
  }

  return (
    <nav className="flex flex-col gap-0.5">
      <Item
        icon={DropIcon}
        label="Todas las notas"
        count={24}
        selected={selected === 'all'}
        onClick={() => onSelect('all')}
      />
      <Item
        icon={StarIcon}
        label="Favoritas"
        count={3}
        selected={selected === 'favorites'}
        onClick={() => onSelect('favorites')}
      />

      <Section title="NOTEBOOKS" addTitle="Nuevo notebook" onAdd={() => setAdding(true)} />
      {adding && (
        <input
          autoFocus
          aria-label="Nombre del notebook"
          placeholder="Nombre"
          onKeyDown={handleKeyDown}
          className="w-full rounded-md border border-border bg-surface px-2 py-1 text-sm text-fg outline-none focus:border-focus"
        />
      )}
      {notebooks.map((nb) => (
        <Item
          key={nb.id}
          icon={NotebookIcon}
          label={nb.name}
          selected={selected === nb.id}
          onClick={() => onSelect(nb.id)}
        />
      ))}

      <div className="h-3" />
      <Item
        icon={TrashIcon}
        label="Papelera"
        count={2}
        selected={selected === 'trash'}
        onClick={() => onSelect('trash')}
      />

      <Section title="ETIQUETAS" />
      {tags.map((t) => (
        <Item
          key={t.id}
          dot={t.color}
          label={t.name}
          count={t.count}
          selected={selected === t.id}
          onClick={() => onSelect(t.id)}
        />
      ))}
    </nav>
  )
}
