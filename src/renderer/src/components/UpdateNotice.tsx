import { useState } from 'react'
import { XIcon } from '@phosphor-icons/react'
import type { Update } from '../../../shared/types'
import { iconBtn } from '../lib/iconButton'

type Props = {
  update: Update
  /** Installs it, which closes the app, or opens its download. */
  onApply: () => Promise<void>
  onDismiss: () => void
}

/** Above the foot of the sidebar when there is a new version of the app. */
export default function UpdateNotice({ update, onApply, onDismiss }: Props): React.JSX.Element {
  const [applying, setApplying] = useState(false)
  const install = update.action === 'install'

  const apply = async (): Promise<void> => {
    setApplying(true)
    try {
      await onApply()
    } finally {
      setApplying(false)
    }
  }

  return (
    <section
      aria-label="Versión nueva"
      className="mx-3 mb-3 flex shrink-0 flex-col gap-2 rounded-lg border border-border bg-bg p-3 text-13"
    >
      <div className="flex items-start gap-2">
        <p role="status" className="min-w-0 flex-1 font-semibold text-strong">
          {install
            ? `noteDrop ${update.version} está lista`
            : `Hay una versión nueva: ${update.version}`}
        </p>
        <button
          type="button"
          aria-label="Ocultar el aviso"
          title="Ocultar"
          onClick={onDismiss}
          className={`${iconBtn} -my-1 -mr-1`}
        >
          <XIcon size={14} />
        </button>
      </div>
      <p className="text-muted">
        {install
          ? 'Tus notas se conservan. También se instala al cerrar la app.'
          : 'Tus notas se conservan. Cerrá la app antes de instalarla.'}
      </p>
      <button
        type="button"
        disabled={applying}
        onClick={apply}
        className="min-h-button rounded-md bg-btn px-3 text-white hover:bg-btn-hover active:bg-btn-active
          disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-focus"
      >
        {install ? 'Reiniciar y actualizar' : 'Descargar'}
      </button>
    </section>
  )
}
