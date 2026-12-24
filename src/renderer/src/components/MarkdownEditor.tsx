import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState
} from 'react'
import { history, historyKeymap, insertNewline, redo, standardKeymap } from '@codemirror/commands'
import { Compartment, EditorState } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { textareaKeymap } from '../lib/editorKeys'
import { externalChange, replaceText, textChange } from '../lib/editorText'
import { continueList } from '../lib/lists'
import { applyCommand, filterCommands, slashQuery } from '../lib/slash'
import type { SlashCommand } from '../lib/slash'

type Slash = { start: number; query: string; active: number; top: number; left: number }

export type MarkdownEditorHandle = {
  /** Swaps in a new text without rebuilding the editor: the caret stays put and it can be undone. */
  replaceText: (text: string) => void
}

type Props = {
  defaultValue: string
  onChange: (body: string) => void
  ref?: React.Ref<MarkdownEditorHandle>
}

const theme = EditorView.theme({
  '&': { flex: '1', minHeight: '0' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'inherit', lineHeight: 'inherit', overflow: 'auto' },
  '.cm-content': {
    minHeight: '100%',
    padding: '0',
    caretColor: 'currentColor',
    // Wraps like a textarea: trailing spaces hang instead of pushing the last word down
    whiteSpace: 'pre-wrap',
    wordBreak: 'normal',
    overflowWrap: 'anywhere'
  },
  '.cm-line': { padding: '0' }
})

const menuAttributes = new Compartment()

function menuState(activeId: string | undefined): Extension {
  return EditorView.contentAttributes.of({
    'aria-autocomplete': 'list',
    ...(activeId && { 'aria-controls': 'slash-menu', 'aria-activedescendant': activeId })
  })
}

function edit(view: EditorView, result: { text: string; caret: number }, userEvent: string): void {
  view.dispatch({
    changes: textChange(view.state.doc.toString(), result.text),
    selection: { anchor: result.caret },
    scrollIntoView: true,
    userEvent
  })
}

/** Markdown editor with a "/" command menu under the caret. */
export default function MarkdownEditor({ defaultValue, onChange, ref }: Props): React.JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const onChangeRef = useRef(onChange)
  const slashRef = useRef<Slash | null>(null)
  const [initialValue] = useState(defaultValue)
  const [slash, renderSlash] = useState<Slash | null>(null)
  const commands = slash ? filterCommands(slash.query) : []
  const active = slash ? Math.min(slash.active, commands.length - 1) : -1
  const activeId = commands[active] ? `slash-${commands[active].id}` : undefined

  // The ref is read by the editor's key handler, which can run before React renders again
  const setSlash = useCallback((next: Slash | null): void => {
    slashRef.current = next
    renderSlash(next)
  }, [])

  const run = useCallback(
    (command: SlashCommand): void => {
      const view = viewRef.current
      const menu = slashRef.current
      if (!view || !menu) return
      const { head } = view.state.selection.main
      const result = applyCommand(view.state.doc.toString(), menu.start, head, command)
      edit(view, result, 'input.complete')
      view.focus()
      setSlash(null)
    },
    [setSlash]
  )

  useImperativeHandle(
    ref,
    () => ({
      replaceText: (text) => {
        const view = viewRef.current
        view?.dispatch(replaceText(view.state, text))
      }
    }),
    []
  )

  useLayoutEffect(() => {
    onChangeRef.current = onChange
  })

  useLayoutEffect(() => {
    const update = (view: EditorView): void => {
      const { empty, head } = view.state.selection.main
      const found = empty ? slashQuery(view.state.doc.toString(), head) : null
      const coords =
        found && filterCommands(found.query).length > 0 ? view.coordsAtPos(found.start) : null
      if (!found || !coords) {
        setSlash(null)
        return
      }
      const box = view.dom.getBoundingClientRect()
      const current = slashRef.current
      setSlash({
        ...found,
        active: current && current.start === found.start ? current.active : 0,
        top: coords.top - box.top + view.defaultLineHeight + 4,
        left: coords.left - box.left
      })
    }

    const handleKeyDown = (e: KeyboardEvent, view: EditorView): boolean => {
      const menu = slashRef.current
      const options = menu ? filterCommands(menu.query) : []
      if (menu && options.length > 0) {
        const selected = Math.min(menu.active, options.length - 1)
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          const delta = e.key === 'ArrowDown' ? 1 : -1
          setSlash({ ...menu, active: (selected + delta + options.length) % options.length })
        } else if (e.key === 'Enter' || e.key === 'Tab') {
          run(options[selected])
        } else if (e.key === 'Escape') {
          setSlash(null)
        } else {
          return false
        }
        return true
      }

      if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return false
      if (e.isComposing) return false
      const { empty, head } = view.state.selection.main
      if (!empty) return false
      const result = continueList(view.state.doc.toString(), head)
      if (!result) return false
      edit(view, result, 'input')
      return true
    }

    // Without a selection, copy and cut leave the clipboard alone instead of taking the whole line
    const ignoreEmptyCopy = (_: ClipboardEvent, view: EditorView): boolean =>
      view.state.selection.main.empty

    const view = new EditorView({
      parent: hostRef.current!,
      state: EditorState.create({
        doc: initialValue,
        extensions: [
          history(),
          EditorView.domEventHandlers({
            keydown: handleKeyDown,
            copy: ignoreEmptyCopy,
            cut: ignoreEmptyCopy,
            click: (_, view) => update(view),
            blur: () => setSlash(null)
          }),
          keymap.of([
            { key: 'Enter', run: insertNewline, shift: insertNewline },
            ...textareaKeymap,
            ...standardKeymap,
            ...historyKeymap,
            { key: 'Mod-Shift-z', run: redo, preventDefault: true }
          ]),
          EditorView.lineWrapping,
          EditorState.tabSize.of(4),
          EditorView.contentAttributes.of({
            'aria-label': 'Texto de la nota',
            spellcheck: 'true',
            autocorrect: 'on'
          }),
          menuAttributes.of(menuState(undefined)),
          EditorView.updateListener.of(({ view, docChanged, transactions }) => {
            if (!docChanged) return
            if (transactions.some((tr) => tr.annotation(externalChange))) {
              setSlash(null)
              return
            }
            onChangeRef.current(view.state.doc.toString())
            update(view)
          }),
          theme
        ]
      })
    })
    viewRef.current = view

    return () => {
      viewRef.current = null
      view.destroy()
    }
  }, [initialValue, run, setSlash])

  useEffect(() => {
    viewRef.current?.dispatch({ effects: menuAttributes.reconfigure(menuState(activeId)) })
  }, [activeId])

  return (
    <div className="relative h-full">
      {/* Size containment keeps a long text from stretching the grid row of the split view */}
      <div
        ref={hostRef}
        className="flex h-full min-h-[60vh] flex-col font-mono text-13 leading-[21px] text-fg [contain:size]"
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
