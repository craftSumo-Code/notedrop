import { useRef, useState } from 'react'
import { caretCoordinates } from '../lib/caret'
import { continueList } from '../lib/lists'
import { applyCommand, filterCommands, slashQuery } from '../lib/slash'
import type { SlashCommand } from '../lib/slash'

type Slash = { start: number; query: string; active: number; top: number; left: number }

type Props = {
  defaultValue: string
  onChange: (body: string) => void
}

/** Markdown textarea with a "/" command menu under the caret. */
export default function MarkdownEditor({ defaultValue, onChange }: Props): React.JSX.Element {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [slash, setSlash] = useState<Slash | null>(null)
  const commands = slash ? filterCommands(slash.query) : []

  const update = (textarea: HTMLTextAreaElement): void => {
    const caret = textarea.selectionStart
    const found = textarea.selectionEnd === caret ? slashQuery(textarea.value, caret) : null
    if (!found || filterCommands(found.query).length === 0) {
      setSlash(null)
      return
    }
    const pos = caretCoordinates(textarea, found.start)
    setSlash((current) => ({
      ...found,
      active: current && current.start === found.start ? current.active : 0,
      top: pos.top + pos.height - textarea.scrollTop + 4,
      left: pos.left
    }))
  }

  const run = (command: SlashCommand): void => {
    const textarea = ref.current
    if (!textarea || !slash) return
    const result = applyCommand(textarea.value, slash.start, textarea.selectionStart, command)
    textarea.value = result.text
    textarea.setSelectionRange(result.caret, result.caret)
    textarea.focus()
    setSlash(null)
    onChange(result.text)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (slash && commands.length > 0) {
      const active = Math.min(slash.active, commands.length - 1)
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const delta = e.key === 'ArrowDown' ? 1 : -1
        setSlash({ ...slash, active: (active + delta + commands.length) % commands.length })
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        run(commands[active])
      } else if (e.key === 'Escape') {
        e.preventDefault()
        setSlash(null)
      }
      return
    }

    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.nativeEvent.isComposing) return
    const textarea = e.currentTarget
    if (textarea.selectionStart !== textarea.selectionEnd) return
    const result = continueList(textarea.value, textarea.selectionStart)
    if (!result) return
    e.preventDefault()
    textarea.value = result.text
    textarea.setSelectionRange(result.caret, result.caret)
    onChange(result.text)
  }

  const active = slash ? Math.min(slash.active, commands.length - 1) : -1

  return (
    <div className="relative h-full">
      <textarea
        ref={ref}
        defaultValue={defaultValue}
        aria-label="Texto de la nota"
        aria-autocomplete="list"
        aria-controls={slash ? 'slash-menu' : undefined}
        aria-activedescendant={slash ? `slash-${commands[active]?.id}` : undefined}
        onChange={(e) => {
          onChange(e.target.value)
          update(e.target)
        }}
        onKeyDown={handleKeyDown}
        onClick={(e) => update(e.currentTarget)}
        onBlur={() => setSlash(null)}
        className="h-full min-h-[60vh] w-full resize-none bg-transparent font-mono text-13 leading-[21px] text-fg outline-none"
      />
      {slash && commands.length > 0 && (
        <div
          style={{ top: slash.top, left: slash.left }}
          className="absolute z-30 w-command-menu overflow-hidden rounded-2xl border border-border bg-surface shadow-lg"
        >
          <div className="flex h-[26px] items-center border-b border-border px-3 text-2xs text-faint">
            Formato básico
          </div>
          <ul
            id="slash-menu"
            role="listbox"
            aria-label="Comandos"
            className="max-h-[187px] overflow-y-auto p-1"
          >
            {commands.map((command, i) => (
              <li
                key={command.id}
                id={`slash-${command.id}`}
                role="option"
                aria-selected={i === active}
                ref={(el) => {
                  if (el && i === active) el.scrollIntoView({ block: 'nearest' })
                }}
                onMouseDown={(e) => {
                  e.preventDefault()
                  run(command)
                }}
                onMouseEnter={() => setSlash({ ...slash, active: i })}
                className="flex h-command-item cursor-default items-center gap-3 rounded-sm px-2 text-13 text-fg
                  aria-selected:bg-row-selected aria-selected:text-row-selected-fg"
              >
                <span className="flex-1 truncate">{command.label}</span>
                <span className="truncate font-mono text-xs text-faint">{command.hint}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
