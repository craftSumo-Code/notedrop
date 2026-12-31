import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState
} from 'react'
import { createPortal } from 'react-dom'
import {
  history,
  historyKeymap,
  insertNewline,
  isolateHistory,
  redo,
  standardKeymap
} from '@codemirror/commands'
import { Compartment, EditorState } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { textareaKeymap } from '../lib/editorKeys'
import { doneTasks } from '../lib/doneTasks'
import { emptyHint } from '../lib/emptyHint'
import { externalChange, replaceText, textChange } from '../lib/editorText'
import { lineNumbers } from '../lib/lineNumbers'
import { continueList } from '../lib/lists'
import {
  applyCommand,
  filterCommands,
  slashCommands,
  slashQuery,
  WRITE_COMMAND
} from '../lib/slash'
import type { SlashCommand } from '../lib/slash'
import type { MarkReport } from '../lib/requestMarks'
import RequestBox from './agents/RequestBox'
import WriteBox from './agents/WriteBox'
import RequestRow from './agents/RequestRow'
import LockedRequestRow from './agents/LockedRequestRow'
import ReviewRow from './agents/ReviewRow'
import {
  askToWrite,
  blocksHistory,
  closeBox,
  configureRequests,
  draftRows,
  editRequest,
  lockedRows,
  lockedSpans,
  markReports,
  openBlock,
  paragraphRequests,
  placeIdea,
  requestsField
} from './agents/paragraphRequests'
import type { DraftRow, LockedRow, NoteRequest, OpenBox } from './agents/paragraphRequests'

type Slash = { start: number; query: string; active: number; top: number; left: number }

export type MarkdownEditorHandle = {
  focus: () => void
  /**
   * Swaps in the text made from the one on screen, without rebuilding the editor: the caret stays
   * put and it can be undone.
   */
  replaceText: (change: (text: string) => string) => void
  /** Changes the text as if it was typed, but from outside: it is reported and can be undone. */
  editText: (change: (text: string) => string) => void
}

export type ParagraphRequests = {
  /** False for a note in the trash. */
  enabled: boolean
  /** Pending requests of the note. */
  items: NoteRequest[]
  onCreate: (line: number, original: string, prompt: string) => Promise<void>
  /** Asks for the text of an idea and sends it right away. */
  onWrite: (line: number, idea: string) => Promise<void>
  onUpdate: (id: string, prompt: string) => Promise<void>
  onRemove: (id: string) => Promise<void>
  onAccept: (id: string) => Promise<void>
  onDiscard: (id: string) => Promise<void>
}

type Props = {
  /** Title of the note: the idea for a text while the note is empty. */
  title: string
  defaultValue: string
  /** `marks` says where each request ended up after the edit. */
  onChange: (body: string, marks: MarkReport[]) => void
  requests: ParagraphRequests
  ref?: React.Ref<MarkdownEditorHandle>
}

const theme = EditorView.theme({
  '&': { flex: '1', minHeight: '0' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    fontFamily: 'inherit',
    lineHeight: 'inherit',
    overflow: 'auto',
    // The highlight of the paragraphs sticks out 14px
    padding: '8px 14px 8px 0'
  },
  '.cm-gutters': {
    // Covers the vertical padding of the scroller too
    boxSizing: 'content-box',
    margin: '-8px 20px -8px 0',
    padding: '8px 0',
    border: 'none',
    borderRight: '1px solid var(--color-border)',
    backgroundColor: 'var(--color-surface)',
    color: 'var(--color-muted)'
  },
  // Room for the number or the padlock of the paragraphs with requests
  '&.cm-with-marks .cm-gutters': { marginRight: '52px' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 8px' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent' },
  '&.cm-focused .cm-activeLineGutter': { color: 'var(--color-strong)', fontWeight: '700' },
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
    userEvent,
    // Its own undo step, however fast one keeps typing
    annotations: isolateHistory.of('full')
  })
}

/** In the trash nothing can be asked for. */
function commandsFor(query: string, canAsk: boolean): SlashCommand[] {
  return filterCommands(
    query,
    canAsk ? slashCommands : slashCommands.filter((command) => command.id !== WRITE_COMMAND)
  )
}

function canAsk(view: EditorView): boolean {
  return view.state.field(requestsField).enabled
}

function inLocked(state: EditorState, pos: number): boolean {
  return lockedSpans(state).some((span) => pos >= span.from && pos <= span.to)
}

/**
 * Markdown editor with numbered lines, a "/" command menu under the caret, a "+" beside each paragraph and the
 * requests of the note under theirs. The paragraphs of the sent ones can't be changed.
 */
export default function MarkdownEditor({
  title,
  defaultValue,
  onChange,
  requests,
  ref
}: Props): React.JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const onChangeRef = useRef(onChange)
  const titleRef = useRef(title)
  const slashRef = useRef<Slash | null>(null)
  const [initialValue] = useState(defaultValue)
  const [slash, renderSlash] = useState<Slash | null>(null)
  const commands = slash ? commandsFor(slash.query, requests.enabled) : []
  const active = slash ? Math.min(slash.active, commands.length - 1) : -1
  const activeId = commands[active] ? `slash-${commands[active].id}` : undefined
  const [box, setBox] = useState<OpenBox | null>(null)
  const [rows, setRows] = useState<(DraftRow | LockedRow)[]>([])
  const itemsRef = useRef(requests.items)
  // Positions are followed by the editor itself: only these changes have to reach it
  const itemsKey = JSON.stringify(
    requests.items.map(({ id, prompt, status, error, startedAt }) => [
      id,
      prompt,
      status,
      error,
      startedAt
    ])
  )
  const editing = requests.items.find((item) => item.id === box?.editing)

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
      if (command.id === WRITE_COMMAND) askToWrite(view, titleRef.current)
    },
    [setSlash]
  )

  const cancelRequest = (): void => {
    const view = viewRef.current
    view?.dispatch({ effects: closeBox.of(null) })
    view?.focus()
  }

  const saveRequest = async ({ host, editing }: OpenBox, prompt: string): Promise<void> => {
    const view = viewRef.current
    const block = view && openBlock(view.state)
    if (!view || !block) return
    if (editing === null) {
      await requests.onCreate(block.line, block.text, prompt)
    } else {
      await requests.onUpdate(editing, prompt)
    }
    leaveBox(view, host)
  }

  const write = async ({ host }: OpenBox, idea: string): Promise<void> => {
    const view = viewRef.current
    const open = view?.state.field(requestsField).open
    if (!view || open?.host !== host) return
    const block = placeIdea(view, open, idea.trim())
    if (!block) return
    await requests.onWrite(block.line, block.text)
    leaveBox(view, host)
  }

  /** Closes a box whose request was saved. */
  const leaveBox = (view: EditorView, host: HTMLElement): void => {
    if (viewRef.current !== view) return
    if (view.state.field(requestsField).open?.host === host) {
      view.dispatch({ effects: closeBox.of(null) })
    }
    // Unless the focus already moved somewhere else while saving
    if (document.activeElement === document.body || host.contains(document.activeElement)) {
      view.focus()
    }
  }

  const resolveRequest = async (resolve: () => Promise<void>): Promise<void> => {
    await resolve()
    viewRef.current?.focus()
  }

  const removeRequest = async (id: string): Promise<void> => {
    try {
      await requests.onRemove(id)
    } catch {
      // The row stays as it was
      return
    }
    viewRef.current?.focus()
  }

  const measure = (): void => viewRef.current?.requestMeasure()

  useImperativeHandle(
    ref,
    () => ({
      focus: () => viewRef.current?.focus(),
      replaceText: (change) => {
        const view = viewRef.current
        view?.dispatch(replaceText(view.state, change(view.state.doc.toString())))
      },
      editText: (change) => {
        const view = viewRef.current
        if (!view) return
        const text = view.state.doc.toString()
        const next = change(text)
        if (next === text) return
        view.dispatch({
          changes: textChange(text, next),
          userEvent: 'input.outside',
          annotations: isolateHistory.of('full')
        })
      }
    }),
    []
  )

  useLayoutEffect(() => {
    onChangeRef.current = onChange
    titleRef.current = title
    itemsRef.current = requests.items
  })

  useLayoutEffect(() => {
    const update = (view: EditorView): void => {
      const { empty, head } = view.state.selection.main
      const found =
        empty && !inLocked(view.state, head) ? slashQuery(view.state.doc.toString(), head) : null
      const coords =
        found && commandsFor(found.query, canAsk(view)).length > 0
          ? view.coordsAtPos(found.start)
          : null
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
      const options = menu ? commandsFor(menu.query, canAsk(view)) : []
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
      // A locked list is not continued: Enter can only leave a line after it
      if (!empty || inLocked(view.state, head)) return false
      const result = continueList(view.state.doc.toString(), head)
      if (!result) return false
      edit(view, result, 'input')
      return true
    }

    // Without a selection, copy and cut leave the clipboard alone instead of taking the whole line
    const ignoreEmptyCopy = (_: ClipboardEvent, view: EditorView): boolean =>
      view.state.selection.main.empty

    let shownRows = ''
    const showRows = (state: EditorState): void => {
      const next = [...draftRows(state), ...lockedRows(state)]
      const key = JSON.stringify(
        next.map((row) => [
          row.id,
          row.prompt,
          ...('status' in row ? [row.status] : [row.number, row.error])
        ])
      )
      if (key === shownRows) return
      shownRows = key
      setRows(next)
    }

    const view = new EditorView({
      parent: hostRef.current!,
      dispatchTransactions: (transactions, view) => {
        view.update(transactions.filter((tr) => !blocksHistory(tr)))
      },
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
          emptyHint,
          menuAttributes.of(menuState(undefined)),
          paragraphRequests,
          doneTasks,
          lineNumbers,
          EditorView.updateListener.of(({ view, state, startState, docChanged, transactions }) => {
            const { open } = state.field(requestsField)
            if (open?.host !== startState.field(requestsField).open?.host) setBox(open)
            showRows(state)
            if (!docChanged) return
            if (transactions.some((tr) => tr.annotation(externalChange))) {
              setSlash(null)
              return
            }
            onChangeRef.current(view.state.doc.toString(), markReports(state))
            // The "/" menu is only for what is typed in the editor
            if (transactions.some((tr) => tr.isUserEvent('input.outside'))) {
              setSlash(null)
              return
            }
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
      setBox(null)
      setRows([])
    }
  }, [initialValue, run, setSlash])

  useLayoutEffect(() => {
    const config = { enabled: requests.enabled, items: itemsRef.current }
    viewRef.current?.dispatch({ effects: configureRequests.of(config) })
  }, [initialValue, requests.enabled, itemsKey])

  useEffect(() => {
    viewRef.current?.dispatch({ effects: menuAttributes.reconfigure(menuState(activeId)) })
  }, [activeId])

  return (
    <div className="relative h-full">
      {/* Size containment keeps a long text from stretching the grid row of the split view */}
      <div
        ref={hostRef}
        className="flex h-full min-h-[60vh] flex-col overflow-hidden rounded-lg border border-border font-mono text-13 leading-[21px] text-fg [contain:size]"
      />
      {box &&
        createPortal(
          box.idea !== null ? (
            <WriteBox
              initialIdea={box.idea}
              onSubmit={(idea) => write(box, idea)}
              onCancel={cancelRequest}
              onRender={measure}
            />
          ) : (
            <RequestBox
              initialPrompt={editing?.prompt}
              submitLabel={box.editing === null ? 'Agregar' : 'Guardar'}
              onSubmit={(prompt) => saveRequest(box, prompt)}
              onCancel={cancelRequest}
              onRender={measure}
            />
          ),
          box.host
        )}
      {rows.map((row) =>
        createPortal(
          !('status' in row) ? (
            <RequestRow
              number={row.number}
              prompt={row.prompt}
              error={row.error}
              onEdit={() => viewRef.current && editRequest(viewRef.current, row.id)}
              onRemove={() => removeRequest(row.id)}
            />
          ) : row.status === 'working' ? (
            <LockedRequestRow
              agentName={row.agentName}
              prompt={row.prompt}
              startedAt={row.startedAt}
            />
          ) : (
            <ReviewRow
              prompt={row.prompt}
              result={row.result ?? ''}
              enabled={requests.enabled}
              onAccept={() => resolveRequest(() => requests.onAccept(row.id))}
              onDiscard={() => resolveRequest(() => requests.onDiscard(row.id))}
            />
          ),
          row.host,
          row.id
        )
      )}
      {slash && commands.length > 0 && (
        <div
          style={{ top: slash.top, left: slash.left }}
          className="absolute z-30 w-command-menu overflow-hidden rounded-2xl border border-border bg-surface shadow-lg"
        >
          <div className="flex h-[26px] items-center border-b border-border px-3 text-2xs text-faint">
            Comandos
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
