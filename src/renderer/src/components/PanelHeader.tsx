import { useEffect } from 'react'
import { SidebarSimpleIcon } from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import { iconBtn } from '../lib/iconButton'
import { ExpandButton, NavButtons } from './ToolbarButtons'
import type { NavProps } from './ToolbarButtons'
import Tooltip from './Tooltip'

const isMac = navigator.userAgent.includes('Mac')

/** What every panel that replaces the note list and the editor needs. */
export type PanelProps = NavProps & {
  expanded: boolean
  onToggleExpand: () => void
  sidebarVisible: boolean
  onToggleSidebar: () => void
  onNewNote: () => void
}

type Props = PanelProps & {
  title: string
  icon: Icon
  iconClass: string
  children?: React.ReactNode
}

export default function PanelHeader({
  title,
  icon: PanelIcon,
  iconClass,
  expanded,
  onToggleExpand,
  sidebarVisible,
  onToggleSidebar,
  onNewNote,
  children,
  ...nav
}: Props): React.JSX.Element {
  // The note list, which owns the "new note" button, is not on screen here
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'n') {
        onNewNote()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onNewNote])

  return (
    <header
      className={`drag flex h-16 shrink-0 items-center gap-3 border-b border-border pr-5 ${
        (expanded || !sidebarVisible) && isMac ? 'pl-20' : 'pl-3'
      }`}
    >
      <div className="flex items-center gap-1">
        {!sidebarVisible && !expanded && (
          <Tooltip label="Mostrar sidebar" shortcut="Mod+/" align="start">
            <button
              className={iconBtn}
              aria-label="Alternar sidebar"
              aria-pressed={false}
              onClick={onToggleSidebar}
            >
              <SidebarSimpleIcon size={20} />
            </button>
          </Tooltip>
        )}
        {expanded && <ExpandButton expanded={expanded} onToggle={onToggleExpand} />}
        <NavButtons {...nav} />
      </div>
      <PanelIcon size={20} className={`shrink-0 ${iconClass}`} />
      <h2 className="truncate text-[17px] font-semibold">{title}</h2>
      {children}
    </header>
  )
}
