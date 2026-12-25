import { formatShortcut } from '../lib/shortcut'

type Props = {
  label: string
  shortcut?: string
  align?: 'center' | 'start' | 'end'
  side?: 'top' | 'bottom'
  /** Keeps the trigger in place without its tooltip, while something else shows next to it. */
  hidden?: boolean
  children: React.ReactNode
}

const position = {
  center: 'left-1/2 -translate-x-1/2',
  start: 'left-0',
  end: 'right-0'
}

const sides = {
  top: 'bottom-full mb-2',
  bottom: 'top-full mt-2'
}

/** Hover/focus tooltip next to its trigger: action name plus an optional shortcut chip. */
export default function Tooltip({
  label,
  shortcut,
  align = 'center',
  side = 'bottom',
  hidden = false,
  children
}: Props): React.JSX.Element {
  return (
    <span className="group/tip relative inline-flex">
      {children}
      {!hidden && (
        <span
          aria-hidden="true"
          data-tooltip={label}
          className={`pointer-events-none absolute z-30 flex flex-col items-center gap-1 rounded-lg
            border border-border bg-surface px-3 py-2 text-xs whitespace-nowrap text-fg opacity-0 shadow-lg
            transition-opacity duration-100 group-hover/tip:opacity-100 group-hover/tip:delay-500
            group-has-[:focus-visible]/tip:opacity-100 ${sides[side]} ${position[align]}`}
        >
          {label}
          {shortcut && (
            <kbd className="rounded-sm border border-border px-1.5 font-sans text-2xs text-muted">
              {formatShortcut(shortcut)}
            </kbd>
          )}
        </span>
      )}
    </span>
  )
}
