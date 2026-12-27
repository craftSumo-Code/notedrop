import { useRef, useState } from 'react'

type LinesProps = { kind: 'old' | 'new'; text: string }

const kinds = {
  old: { sign: '-', label: 'Texto actual', row: 'bg-proposal-old', mark: 'text-danger-fg' },
  new: { sign: '+', label: 'Propuesta', row: 'bg-proposal-new', mark: 'text-ready' }
}

function Lines({ kind, text }: LinesProps): React.JSX.Element {
  const { sign, label, row, mark } = kinds[kind]
  return (
    <div role="group" aria-label={label} className={`flex gap-2.5 px-3 py-1 ${row}`}>
      <span aria-hidden="true" className={mark}>
        {sign}
      </span>
      <p className="min-w-0 flex-1 whitespace-pre-wrap text-strong [overflow-wrap:anywhere]">
        {text}
      </p>
    </div>
  )
}

const action =
  'h-7 shrink-0 rounded-md px-3 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-focus'

type Props = {
  /** Beside the buttons. */
  header?: React.ReactNode
  /** The paragraph as it is now, when it isn't already on screen. */
  original?: string
  result: string
  /** False for a note in the trash: it can only be read. */
  enabled?: boolean
  onAccept: () => Promise<void>
  onDiscard: () => Promise<void>
}

/** What an agent proposes for a paragraph, to accept it or discard it. */
export default function Proposal({
  header,
  original,
  result,
  enabled = true,
  onAccept,
  onDiscard
}: Props): React.JSX.Element {
  const [error, setError] = useState<string | null>(null)
  const busy = useRef(false)

  const resolve = async (run: () => Promise<void>, failure: string): Promise<void> => {
    if (busy.current) return
    busy.current = true
    setError(null)
    try {
      await run()
    } catch {
      setError(failure)
    } finally {
      busy.current = false
    }
  }

  const accept = (): Promise<void> =>
    resolve(
      onAccept,
      'No se pudo aplicar. Si el párrafo cambió, descartá la propuesta y pedilo de nuevo.'
    )
  const discard = (): Promise<void> => resolve(onDiscard, 'No se pudo descartar. Probá de nuevo.')

  return (
    <div className="flex flex-col gap-1.5">
      {header && <div className="flex min-h-[30px] flex-wrap items-center gap-x-2">{header}</div>}
      <div className="overflow-hidden rounded-lg font-mono text-13 leading-[21px]">
        {original !== undefined && <Lines kind="old" text={original} />}
        <Lines kind="new" text={result} />
      </div>
      {enabled && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {error && (
            <p role="alert" className="min-w-0 flex-[1_1_14rem] text-13 text-danger-fg">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={discard}
            className={`${action} border border-btn-outline text-fg hover:bg-row-hover`}
          >
            Descartar
          </button>
          <button
            type="button"
            onClick={accept}
            className={`${action} bg-btn text-white hover:bg-btn-hover active:bg-btn-active`}
          >
            Aceptar
          </button>
        </div>
      )}
    </div>
  )
}
