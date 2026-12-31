import { KanbanIcon, ListBulletsIcon } from '@phosphor-icons/react'

const options = [
  { board: false, label: 'Lista', Icon: ListBulletsIcon },
  { board: true, label: 'Tablero', Icon: KanbanIcon }
]

type Props = {
  /** Whether the notes are on screen as a board. */
  board: boolean
  /** Changes to the other view. */
  onChange: () => void
}

export default function ViewToggle({ board, onChange }: Props): React.JSX.Element {
  return (
    <div
      role="group"
      aria-label="Ver como"
      className="flex shrink-0 rounded-md border border-border"
    >
      {options.map(({ board: value, label, Icon }) => (
        <button
          key={label}
          type="button"
          aria-pressed={board === value}
          onClick={() => {
            if (board !== value) onChange()
          }}
          className="flex h-chip items-center gap-1 rounded-md px-2 text-2xs text-muted hover:text-fg
            aria-pressed:bg-row-selected aria-pressed:text-row-selected-fg
            focus-visible:outline-2 focus-visible:outline-focus"
        >
          <Icon size={12} />
          {label}
        </button>
      ))}
    </div>
  )
}
