import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowsInSimpleIcon,
  ArrowsOutSimpleIcon
} from '@phosphor-icons/react'
import { iconBtn } from '../lib/iconButton'
import Tooltip from './Tooltip'

type ExpandProps = { expanded: boolean; onToggle: () => void }

export function ExpandButton({ expanded, onToggle }: ExpandProps): React.JSX.Element {
  return (
    <Tooltip
      label={expanded ? 'Contraer editor' : 'Expandir editor'}
      shortcut="Mod+Shift+F"
      align="start"
    >
      <button
        className={iconBtn}
        aria-label="Expandir editor"
        aria-pressed={expanded}
        onClick={onToggle}
      >
        {/* duotone puts a filled square behind these two arrows */}
        {expanded ? (
          <ArrowsInSimpleIcon size={20} weight="regular" />
        ) : (
          <ArrowsOutSimpleIcon size={20} weight="regular" />
        )}
      </button>
    </Tooltip>
  )
}

export type NavProps = {
  canBack: boolean
  canForward: boolean
  onBack: () => void
  onForward: () => void
}

// Mod+[ and Mod+] click these ids, so every view that replaces the editor renders them too
export function NavButtons({
  canBack,
  canForward,
  onBack,
  onForward
}: NavProps): React.JSX.Element {
  return (
    <>
      <Tooltip label="Atrás" shortcut="Mod+[">
        <button
          className={`${iconBtn} disabled:pointer-events-none disabled:opacity-40`}
          id="nav-back"
          aria-label="Atrás"
          disabled={!canBack}
          onClick={onBack}
        >
          <ArrowLeftIcon size={20} />
        </button>
      </Tooltip>
      <Tooltip label="Adelante" shortcut="Mod+]">
        <button
          className={`${iconBtn} disabled:pointer-events-none disabled:opacity-40`}
          id="nav-forward"
          aria-label="Adelante"
          disabled={!canForward}
          onClick={onForward}
        >
          <ArrowRightIcon size={20} />
        </button>
      </Tooltip>
    </>
  )
}
