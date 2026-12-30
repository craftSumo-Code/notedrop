import { createContext, useContext } from 'react'
import Markdown from 'react-markdown'
import type { ExtraProps } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { emptyTasks } from '../lib/emptyTasks'
import { isTask } from '../lib/toggleTask'
import type { TaskPlace } from '../lib/toggleTask'

type HastNode = NonNullable<ExtraProps['node']>['children'][number]

type LinkProps = {
  href?: string
  children?: React.ReactNode
}

function Link({ href, children }: LinkProps): React.JSX.Element {
  // Footnotes jump inside the note
  if (href?.startsWith('#')) return <a href={href}>{children}</a>
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

/** A wide table scrolls on its own instead of stretching the preview. */
function Table({ children }: { children?: React.ReactNode }): React.JSX.Element {
  return (
    <div className="table-scroll">
      <table>{children}</table>
    </div>
  )
}

type Tasks = {
  body: string
  isLocked: (line: number) => boolean
  onToggle: (place: TaskPlace, done: boolean) => void
}

const TasksContext = createContext<Tasks | null>(null)
/** The list item a checkbox belongs to. */
const TaskContext = createContext<{ place: TaskPlace; label: string } | null>(null)

const NESTED = ['ul', 'ol', 'blockquote', 'pre', 'div', 'table']

/** The text of a task, without what hangs from it. */
function textOf(node: HastNode): string {
  if (node.type === 'text') return node.value
  if (node.type !== 'element' || NESTED.includes(node.tagName)) return ''
  return node.children.map(textOf).join('')
}

function Item({
  node,
  children,
  ...props
}: React.ComponentProps<'li'> & ExtraProps): React.JSX.Element {
  const start = node?.position?.start
  // Every item sets it, so that none takes the one of the item it hangs from
  const task = node &&
    start && {
      place: { line: start.line, column: start.column },
      label: node.children.map(textOf).join('').trim()
    }
  return (
    <li {...props}>
      <TaskContext value={task ?? null}>{children}</TaskContext>
    </li>
  )
}

/** The only inputs of the preview are the checkboxes of the tasks. */
function Checkbox({ checked }: { checked?: boolean }): React.JSX.Element {
  const tasks = useContext(TasksContext)
  const task = useContext(TaskContext)
  const locked = task !== null && tasks !== null && tasks.isLocked(task.place.line)
  const enabled = task !== null && tasks !== null && !locked && isTask(tasks.body, task.place)
  return (
    <input
      type="checkbox"
      aria-label={task?.label || 'Tarea sin texto'}
      title={locked ? 'Este párrafo tiene un pedido en curso o para revisar' : undefined}
      checked={checked ?? false}
      disabled={!enabled}
      onChange={(e) => {
        if (enabled) tasks.onToggle(task.place, e.target.checked)
      }}
    />
  )
}

const components = { a: Link, table: Table, li: Item, input: Checkbox }

const footnotes = {
  footnoteLabel: 'Notas al pie',
  footnoteLabelProperties: {},
  footnoteBackLabel: 'Volver al texto'
}

type Props = {
  body: string
  /** Whether the task on a line (from 1) can't be changed now. */
  isLocked: (line: number) => boolean
  onToggleTask: (place: TaskPlace, done: boolean) => void
}

export default function Preview({ body, isLocked, onToggleTask }: Props): React.JSX.Element {
  return (
    <div role="region" aria-label="Vista previa" className="markdown min-w-0">
      <TasksContext value={{ body, isLocked, onToggle: onToggleTask }}>
        <Markdown
          remarkPlugins={[remarkGfm, emptyTasks]}
          remarkRehypeOptions={footnotes}
          components={components}
        >
          {body}
        </Markdown>
      </TasksContext>
    </div>
  )
}
