import { useState } from 'react'
import { CheckIcon } from '@phosphor-icons/react'
import type { ApiKeyStatus, SaveKeyResult } from '../../../../shared/types'

const CONSOLE_URL = 'https://platform.claude.com/'

const failures: Record<Extract<SaveKeyResult, { ok: false }>['reason'], string> = {
  rejected: 'Claude rechazó esta clave y no se guardó. Revisá que esté completa o creá una nueva.',
  offline: 'No se pudo conectar con Claude y la clave no se guardó. Revisá tu conexión a internet.',
  unknown: 'No se pudo comprobar la clave y no se guardó. Probá de nuevo en un rato.'
}

const button =
  'h-10 shrink-0 rounded-lg px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-focus'
const outlined = `${button} border border-btn-outline text-fg hover:bg-row-hover disabled:opacity-50`

type FormProps = {
  onSave: (key: string) => Promise<SaveKeyResult>
  onSaved: () => void
  /** Only when there is a key to keep. */
  onCancel?: () => void
}

function KeyForm({ onSave, onSaved, onCancel }: FormProps): React.JSX.Element {
  const [key, setKey] = useState('')
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (checking || !key.trim()) return
    setChecking(true)
    setError(null)
    try {
      const result = await onSave(key)
      if (result.ok) {
        onSaved()
      } else {
        setError(failures[result.reason])
      }
    } catch {
      setError('No se pudo guardar la clave. Probá de nuevo.')
    } finally {
      setChecking(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input
          type="password"
          autoComplete="off"
          autoFocus={onCancel !== undefined}
          aria-labelledby="settings-key"
          aria-describedby="settings-key-help"
          aria-invalid={error !== null}
          placeholder="sk-ant-…"
          value={key}
          onChange={(e) => {
            setKey(e.target.value)
            setError(null)
          }}
          className="h-10 min-w-0 flex-1 rounded-lg border border-agent-700 bg-surface px-3 font-mono text-sm
            text-strong placeholder:text-muted focus-visible:outline-2 focus-visible:outline-focus
            aria-invalid:border-danger-fg"
        />
        <button
          type="submit"
          disabled={checking || !key.trim()}
          className="h-10 shrink-0 rounded-lg bg-agent-500 px-4 text-sm font-semibold text-agent-500-fg
            focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50"
        >
          {checking ? 'Comprobando…' : 'Comprobar y guardar'}
        </button>
        {onCancel && (
          <button type="button" disabled={checking} onClick={onCancel} className={outlined}>
            Cancelar
          </button>
        )}
      </div>
      <p
        id="settings-key-help"
        role={error ? 'alert' : undefined}
        className={`text-13 ${error ? 'text-danger-fg' : 'text-muted'}`}
      >
        {error ??
          'Se comprueba y se guarda cifrada. El uso se cobra en tu cuenta de Claude Console.'}
      </p>
    </form>
  )
}

type RemoveProps = { onRemove: () => Promise<void>; onRemoved: () => void; onCancel: () => void }

function ConfirmRemove({ onRemove, onRemoved, onCancel }: RemoveProps): React.JSX.Element {
  const [failed, setFailed] = useState(false)

  const remove = async (): Promise<void> => {
    try {
      await onRemove()
      onRemoved()
    } catch {
      setFailed(true)
    }
  }

  return (
    <div
      role="group"
      aria-label="Quitar la clave"
      className="flex items-center gap-2 rounded-xl bg-danger-bg p-3 pl-4"
    >
      <div className="flex flex-1 flex-col gap-1">
        <span className="text-sm font-semibold text-strong">¿Quitar la clave?</span>
        <span role={failed ? 'alert' : undefined} className="text-13 text-strong">
          {failed
            ? 'No se pudo quitar. Probá de nuevo.'
            : 'Los agentes vuelven a responder con textos simulados.'}
        </span>
      </div>
      <button type="button" autoFocus onClick={onCancel} className={outlined}>
        Cancelar
      </button>
      <button type="button" onClick={remove} className={`${button} text-danger-fg`}>
        Quitar clave
      </button>
    </div>
  )
}

type Props = {
  status: ApiKeyStatus
  onSave: (key: string) => Promise<SaveKeyResult>
  onRemove: () => Promise<void>
}

export default function KeySection({ status, onSave, onRemove }: Props): React.JSX.Element {
  const [mode, setMode] = useState<'shown' | 'changing' | 'removing'>('shown')
  const hasKey = status !== 'none'
  const show = (): void => setMode('shown')

  return (
    <section aria-labelledby="settings-key" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 id="settings-key" className="text-base font-semibold text-strong">
          Clave de API de Claude
        </h3>
        <p role="status" className="text-13 text-muted">
          {hasKey ? (
            'Los agentes responden con Claude. Reciben el párrafo y tu pedido, nunca la nota entera.'
          ) : (
            <>
              Sin una clave, los agentes responden con textos simulados.{' '}
              <a
                href={CONSOLE_URL}
                target="_blank"
                rel="noreferrer"
                className="rounded text-accent-300 hover:text-accent-400 focus-visible:outline-2
                  focus-visible:outline-focus"
              >
                Crear una clave
              </a>
            </>
          )}
        </p>
      </div>
      {!hasKey || mode === 'changing' ? (
        <KeyForm onSave={onSave} onSaved={show} onCancel={hasKey ? show : undefined} />
      ) : mode === 'removing' ? (
        <ConfirmRemove onRemove={onRemove} onRemoved={show} onCancel={show} />
      ) : (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-surface p-3 pl-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="font-mono text-sm text-strong">sk-ant-••••••••</span>
            <span className="flex items-center gap-1.5 text-13 text-muted">
              <CheckIcon
                aria-hidden="true"
                size={14}
                weight="bold"
                className="shrink-0 text-ready"
              />
              {status === 'saved'
                ? 'Clave comprobada y guardada'
                : 'Clave comprobada. Esta computadora no puede guardarla cifrada: vale hasta que cierres la app.'}
            </span>
          </div>
          <button type="button" onClick={() => setMode('changing')} className={outlined}>
            Cambiar
          </button>
          <button
            type="button"
            onClick={() => setMode('removing')}
            className={`${button} text-danger-fg hover:bg-row-hover`}
          >
            Quitar
          </button>
        </div>
      )}
    </section>
  )
}
