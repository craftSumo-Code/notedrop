import type { Agent } from '../../../../shared/types'

const models = [
  { name: 'Claude Opus 5.6', use: 'Entiende mejor lo difícil', price: 'US$ 4 y US$ 20' },
  { name: 'Claude Sonnet 5.6', use: 'Equilibra calidad y precio', price: 'US$ 2 y US$ 10' },
  {
    name: 'Claude Haiku 5.5',
    use: 'El más barato, para lo simple',
    price: 'US$ 0,10 y US$ 0,50'
  }
]

type ModelSelectProps = { id: string; label?: string }

function ModelSelect({ id, label }: ModelSelectProps): React.JSX.Element {
  return (
    <select
      id={id}
      aria-label={label}
      disabled
      className="h-8.5 w-44 shrink-0 rounded-md border border-border bg-bg px-2 text-13 text-fg"
    >
      <option>Sin elegir</option>
    </select>
  )
}

type Props = { agents: Agent[] }

/** Not connected yet (issue 28): it shows what will be set up here, with every control disabled. */
export default function ApiSection({ agents }: Props): React.JSX.Element {
  const rows = [
    ...agents.map(({ id, name, instructions }) => ({ id, name, detail: instructions })),
    // Not in the database: it takes the requests that match no other agent
    { id: 'general', name: 'General', detail: 'Responde si ningún otro agente coincide.' }
  ]

  return (
    <div className="flex flex-col gap-5.5">
      <p role="note" className="rounded-xl bg-agent-900 px-4 py-3 text-13 text-agent-300">
        <strong className="font-semibold">Todavía no se puede usar.</strong> Por ahora los agentes
        responden con textos simulados.
      </p>

      <section aria-labelledby="settings-key" className="flex flex-col gap-3">
        <h3 id="settings-key" className="text-base font-semibold text-strong">
          Clave de API de Claude
        </h3>
        <div className="flex gap-2">
          <input
            type="password"
            disabled
            aria-labelledby="settings-key"
            placeholder="sk-ant-…"
            className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 font-mono text-sm
              placeholder:text-muted disabled:opacity-60"
          />
          <button
            type="button"
            disabled
            className="h-10 shrink-0 rounded-lg bg-agent-500 px-4 text-sm font-semibold text-agent-500-fg
              disabled:opacity-50"
          >
            Comprobar y guardar
          </button>
        </div>
      </section>

      <section aria-labelledby="settings-models" className="flex flex-col gap-3">
        <div className="flex items-end gap-2.5">
          <div className="flex flex-1 flex-col gap-1">
            <h3 id="settings-models" className="text-base font-semibold text-strong">
              Modelo de cada agente
            </h3>
            <p className="text-13 text-muted">Vas a poder elegirlos cuando cargues la clave.</p>
          </div>
          <label htmlFor="model-all" className="text-13 leading-8.5 text-muted">
            Para todos
          </label>
          <ModelSelect id="model-all" />
        </div>
        <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-surface">
          {rows.map(({ id, name, detail }) => (
            <li key={id} className="flex items-center gap-3 py-1.75 pr-3.5 pl-4">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-sm font-semibold text-strong">{name}</span>
                <span title={detail} className="truncate text-xs text-muted">
                  {detail}
                </span>
              </div>
              <ModelSelect id={`model-${id}`} label={`Modelo de ${name}`} />
            </li>
          ))}
        </ul>
        <ul className="mt-1 grid grid-cols-3 gap-4">
          {models.map(({ name, use, price }) => (
            <li key={name} className="flex flex-col gap-0.5 text-xs text-muted">
              <span className="text-13 font-semibold text-strong">{name}</span>
              <span>{use}</span>
              <span>{price}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">
          Precio de lo que se envía y de lo que responde, por millón de tokens.
        </p>
      </section>
    </div>
  )
}
