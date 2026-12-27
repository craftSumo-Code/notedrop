import Robot from './Robot'

type Props = {
  number: number
  prompt: string
  /** Why it couldn't be answered the last time it was sent. */
  error: string | null
  onEdit: () => void
  onRemove: () => void
}

const action =
  'shrink-0 rounded px-1.5 py-1 text-xs text-fg hover:bg-row-hover focus-visible:outline-2 focus-visible:outline-focus'

export default function RequestRow({
  number,
  prompt,
  error,
  onEdit,
  onRemove
}: Props): React.JSX.Element {
  return (
    <div
      role="group"
      aria-label={`Pedido ${number} en borrador`}
      className="flex min-h-[30px] flex-wrap items-center gap-x-3 font-sans text-13 leading-[1.4]"
    >
      {/* In a narrow column the buttons go to a second line instead of cutting the prompt short */}
      <span className="flex min-w-0 flex-[1_1_14rem] items-center gap-3">
        <span className="flex min-w-0 items-center gap-1.5 font-semibold text-agent-300">
          <Robot state="still" size={21} />
          <span className="truncate" title={prompt}>
            {prompt}
          </span>
        </span>
        <span className="shrink-0 whitespace-nowrap text-muted">en borrador</span>
      </span>
      <span className="ml-auto flex shrink-0 gap-1">
        <button type="button" onClick={onEdit} className={action}>
          Editar
        </button>
        <button type="button" onClick={onRemove} className={action}>
          Quitar
        </button>
      </span>
      {error && <p className="basis-full pb-1 text-danger-fg">{error}</p>}
    </div>
  )
}
