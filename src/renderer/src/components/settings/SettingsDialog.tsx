import { useEffect, useRef, useState } from 'react'
import { CircleHalfIcon, KeyIcon, XIcon } from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import type { Agent, Settings, Theme } from '../../../../shared/types'
import { iconBtn } from '../../lib/iconButton'
import ApiSection from './ApiSection'
import type { ApiActions } from './ApiSection'
import ThemeSection from './ThemeSection'

type SectionId = 'theme' | 'api'

const sections: { id: SectionId; label: string; icon: Icon }[] = [
  { id: 'theme', label: 'Tema', icon: CircleHalfIcon },
  { id: 'api', label: 'API de Claude', icon: KeyIcon }
]

type Props = ApiActions & {
  settings: Settings
  agents: Agent[]
  /** Returns whether it was saved. */
  onChangeTheme: (theme: Theme) => Promise<boolean>
  onClose: () => void
}

export default function SettingsDialog({
  settings,
  agents,
  onChangeTheme,
  onClose,
  ...api
}: Props): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [section, setSection] = useState<SectionId>('theme')

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="settings-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="m-auto h-170 w-215 overflow-hidden rounded-2xl border border-border bg-bg p-0 text-fg
        shadow-2xl backdrop:bg-backdrop"
    >
      <div className="flex h-full flex-col">
        <div className="flex h-13 shrink-0 items-center border-b border-border pr-3 pl-6">
          <h2 id="settings-title" className="flex-1 text-[17px] font-semibold text-strong">
            Configuración
          </h2>
          <button
            type="button"
            aria-label="Cerrar la configuración"
            title="Cerrar"
            onClick={onClose}
            className={iconBtn}
          >
            <XIcon size={16} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1">
          <nav
            aria-label="Secciones de la configuración"
            className="flex w-prefs-nav shrink-0 flex-col gap-0.5 border-r border-border bg-surface px-2 py-3"
          >
            {sections.map(({ id, label, icon: SectionIcon }) => (
              <button
                key={id}
                type="button"
                aria-current={id === section ? 'page' : undefined}
                data-selected={id === section}
                onClick={() => setSection(id)}
                className="flex h-prefs-row items-center gap-2.5 rounded-md px-2.5 text-left text-sm font-medium
                  text-fg hover:bg-row-hover data-[selected=true]:bg-row-selected
                  data-[selected=true]:text-row-selected-fg
                  focus-visible:outline-2 focus-visible:outline-focus"
              >
                <SectionIcon size={16} className="shrink-0" />
                {label}
              </button>
            ))}
            <p className="mt-auto px-2.5 text-13 text-muted">Versión {settings.version}</p>
          </nav>
          <div className="min-w-0 flex-1 overflow-y-auto px-6 py-5">
            {section === 'theme' ? (
              <ThemeSection theme={settings.theme} onChange={onChangeTheme} />
            ) : (
              <ApiSection
                agents={agents}
                apiKey={settings.apiKey}
                models={settings.models}
                {...api}
              />
            )}
          </div>
        </div>
      </div>
    </dialog>
  )
}
