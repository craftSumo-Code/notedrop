import { useState } from 'react'
import { DropIcon, StarIcon, NotebookIcon, TrashIcon, PlusIcon } from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'

const notebooks = [
  { id: 'trabajo', name: 'Trabajo', count: 8 },
  { id: 'proyectos', name: 'Proyectos', count: 6 },
  { id: 'personal', name: 'Personal', count: 5 },
  { id: 'ideas', name: 'Ideas', count: 5 }
]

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
      <span className="text-xs text-faint">{count}</span>
    </button>
  )
}

function Section({ title }: { title: string }): React.JSX.Element {
  return (
    <div className="mt-4 mb-1 flex items-center px-2 text-[10px] font-semibold tracking-wider text-faint">
      <span className="flex-1">{title}</span>
      <PlusIcon size={12} className="cursor-pointer hover:text-fg" />
    </div>
  )
}

export default function Sidebar(): React.JSX.Element {
  const [selected, setSelected] = useState('all')

  return (
    <nav className="flex flex-col gap-0.5">
      <Item
        icon={DropIcon}
        label="Todas las notas"
        count={24}
        selected={selected === 'all'}
        onClick={() => setSelected('all')}
      />
      <Item
        icon={StarIcon}
        label="Favoritas"
        count={3}
        selected={selected === 'favorites'}
        onClick={() => setSelected('favorites')}
      />

      <Section title="NOTEBOOKS" />
      {notebooks.map((nb) => (
        <Item
          key={nb.id}
          icon={NotebookIcon}
          label={nb.name}
          count={nb.count}
          selected={selected === nb.id}
          onClick={() => setSelected(nb.id)}
        />
      ))}

      <div className="h-3" />
      <Item
        icon={TrashIcon}
        label="Papelera"
        count={2}
        selected={selected === 'trash'}
        onClick={() => setSelected('trash')}
      />

      <Section title="ETIQUETAS" />
      {tags.map((t) => (
        <Item
          key={t.id}
          dot={t.color}
          label={t.name}
          count={t.count}
          selected={selected === t.id}
          onClick={() => setSelected(t.id)}
        />
      ))}
    </nav>
  )
}
