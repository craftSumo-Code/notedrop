import { GearSixIcon } from '@phosphor-icons/react'
import { iconBtn } from '../lib/iconButton'

type Props = { userName: string; onOpenSettings: () => void }

export default function SidebarFooter({ userName, onOpenSettings }: Props): React.JSX.Element {
  return (
    <footer className="flex h-14 shrink-0 items-center gap-2.5 border-t border-border pr-3 pl-4">
      <span
        aria-hidden="true"
        className="flex size-7.5 shrink-0 items-center justify-center rounded-full bg-accent-900 text-13
          font-semibold text-accent-300"
      >
        {userName.charAt(0).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1 truncate text-13 font-medium text-strong">{userName}</span>
      <button
        type="button"
        aria-label="Configuración"
        aria-haspopup="dialog"
        title="Configuración"
        onClick={onOpenSettings}
        className={iconBtn}
      >
        <GearSixIcon size={18} />
      </button>
    </footer>
  )
}
