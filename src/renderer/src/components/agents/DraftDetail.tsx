import { useEffect, useRef, useState } from 'react'
import type { AgentRequest } from '../../../../shared/types'
import RequestBox from './RequestBox'

type Props = {
  request: AgentRequest
  onUpdate: (id: string, prompt: string) => Promise<void>
  onRemove: (id: string) => Promise<void>
}

const link =
  'rounded text-accent-300 hover:text-accent-400 focus-visible:outline-2 focus-visible:outline-focus'

/** The paragraph of a draft, to read it, change what was asked or take the request away. */
export default function DraftDetail({ request, onUpdate, onRemove }: Props): React.JSX.Element {
  const [editing, setEditing] = useState(false)
  const editRef = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)

  useEffect(() => {
    if (editing || !returnFocus.current) return
    returnFocus.current = false
    editRef.current?.focus()
  }, [editing])

  const close = (): void => {
    returnFocus.current = true
    setEditing(false)
  }

  const remove = (): void => {
    onRemove(request.id).catch(() => {
      // The row stays as it was
    })
  }

  return (
    <>
      <p className="whitespace-pre-wrap text-fg [overflow-wrap:anywhere]">{request.original}</p>
      {editing ? (
        <div className="pt-2">
          <RequestBox
            initialPrompt={request.prompt}
            submitLabel="Guardar"
            onSubmit={async (prompt) => {
              await onUpdate(request.id, prompt)
              close()
            }}
            onCancel={close}
          />
        </div>
      ) : (
        <div className="flex gap-4 pt-1.5">
          <button ref={editRef} type="button" onClick={() => setEditing(true)} className={link}>
            Editar
          </button>
          <button type="button" onClick={remove} className={link}>
            Quitar
          </button>
        </div>
      )}
    </>
  )
}
