import Robot from './Robot'
import SendAllButton from './SendAllButton'

type Props = {
  title: string
  detail: string
  onViewDrafts: () => void
  onSendAll: () => void
}

/** The violet bar under the editor: how many drafts there are and where, and what to do with them. */
export default function DraftsBar({
  title,
  detail,
  onViewDrafts,
  onSendAll
}: Props): React.JSX.Element {
  return (
    // The buttons lie over the bar, outside the region, which only says what there is
    <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_fit-content(55%)]">
      <div
        role="region"
        aria-label="Pedidos"
        className="col-span-2 col-start-1 row-start-1 grid min-h-14 grid-cols-subgrid border-t
          border-agent-700 bg-agent-900 text-sm"
      >
        <div className="col-start-1 flex flex-wrap content-center items-center gap-x-3 py-2 pr-3 pl-7">
          <Robot state="still" size={23} />
          <span className="font-semibold text-strong">{title}</span>
          <span className="text-13 text-strong">{detail}</span>
        </div>
      </div>
      <div className="col-start-2 row-start-1 flex flex-wrap content-center items-center justify-end gap-3 py-2 pr-5">
        <button
          type="button"
          onClick={onViewDrafts}
          className="h-[34px] rounded-md border border-btn-outline px-3.5 text-13 font-medium whitespace-nowrap
            text-fg hover:bg-row-hover focus-visible:outline-2 focus-visible:outline-focus"
        >
          Ver borradores
        </button>
        <SendAllButton onClick={onSendAll} />
      </div>
    </div>
  )
}
