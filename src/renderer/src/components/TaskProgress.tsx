import { countTasks } from '../lib/tasks'

export default function TaskProgress({ body }: { body: string }): React.JSX.Element | null {
  const { done, total } = countTasks(body)
  if (total === 0) {
    return null
  }

  return (
    <span className="relative flex items-center gap-2 text-xs text-muted">
      <span aria-hidden="true" className="h-1 w-20 overflow-hidden rounded-full bg-faint/40">
        <span
          className="block h-full bg-accent-400"
          style={{ width: `${(done / total) * 100}%` }}
        />
      </span>
      <span>
        {done} de {total}
        <span className="sr-only"> tareas completadas</span>
      </span>
    </span>
  )
}
