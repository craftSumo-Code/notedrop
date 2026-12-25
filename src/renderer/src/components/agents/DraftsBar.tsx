import Robot from './Robot'

type Props = { title: string; detail: string }

/** The violet bar under the editor: how many drafts there are and where. */
export default function DraftsBar({ title, detail }: Props): React.JSX.Element {
  return (
    <div
      role="region"
      aria-label="Pedidos"
      className="flex min-h-14 shrink-0 flex-wrap content-center items-center gap-x-3 border-t
        border-agent-700 bg-agent-900 py-2 pr-5 pl-7 text-sm"
    >
      <Robot state="still" size={23} />
      <span className="font-semibold text-strong">{title}</span>
      <span className="text-13 text-strong">{detail}</span>
    </div>
  )
}
