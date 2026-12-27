import { useState } from 'react'
import { GENERAL_AGENT, isModel, modelOf, models } from '../../../../shared/models'
import type { ModelChoices, ModelId } from '../../../../shared/models'
import type { Agent } from '../../../../shared/types'

type ModelSelectProps = {
  id: string
  label?: string
  /** Null when the agents don't share one. */
  value: ModelId | null
  disabled: boolean
  onChange: (model: ModelId) => void
}

function ModelSelect({
  id,
  label,
  value,
  disabled,
  onChange
}: ModelSelectProps): React.JSX.Element {
  return (
    <select
      id={id}
      aria-label={label}
      disabled={disabled}
      value={value ?? ''}
      onChange={(e) => {
        if (isModel(e.target.value)) onChange(e.target.value)
      }}
      className="h-8.5 w-44 shrink-0 rounded-md border border-border bg-bg px-2 text-13 text-strong
        focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-60"
    >
      {value === null && (
        <option value="" disabled>
          Distintos
        </option>
      )}
      {models.map((model) => (
        <option key={model.id} value={model.id}>
          {model.name}
        </option>
      ))}
    </select>
  )
}

type Props = {
  agents: Agent[]
  choices: ModelChoices
  /** False without a key: nothing uses the models. */
  enabled: boolean
  onChange: (agentIds: string[], model: ModelId) => Promise<void>
}

export default function ModelsSection({
  agents,
  choices,
  enabled,
  onChange
}: Props): React.JSX.Element {
  const [failed, setFailed] = useState(false)
  const rows = [
    ...agents.map(({ id, name, instructions }) => ({ id, name, detail: instructions })),
    // Not in the database: it takes the requests that match no other agent
    {
      id: GENERAL_AGENT,
      name: 'General',
      detail: 'Responde si ningún otro coincide; los agentes nuevos usan su modelo'
    }
  ].map((row) => ({ ...row, model: modelOf(choices, row.id) }))
  const shared = rows.every((row) => row.model === rows[0].model) ? rows[0].model : null

  const choose = async (agentIds: string[], model: ModelId): Promise<void> => {
    setFailed(false)
    try {
      await onChange(agentIds, model)
    } catch {
      setFailed(true)
    }
  }

  return (
    <section aria-labelledby="settings-models" className="flex flex-col gap-3">
      <div className="flex items-end gap-2.5">
        <div className="flex flex-1 flex-col gap-1">
          <h3 id="settings-models" className="text-base font-semibold text-strong">
            Modelo de cada agente
          </h3>
          <p className="text-13 text-muted">
            {enabled
              ? 'Los cambios valen desde el próximo pedido.'
              : 'Vas a poder elegirlos cuando cargues la clave.'}
          </p>
        </div>
        <label htmlFor="model-all" className="text-13 leading-8.5 text-muted">
          Para todos
        </label>
        <ModelSelect
          id="model-all"
          value={shared}
          disabled={!enabled}
          onChange={(model) =>
            choose(
              rows.map((row) => row.id),
              model
            )
          }
        />
      </div>
      {failed && (
        <p role="alert" className="text-13 text-danger-fg">
          No se pudo guardar el modelo. Probá de nuevo.
        </p>
      )}
      <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-surface">
        {rows.map(({ id, name, detail, model }) => (
          <li key={id} className="flex items-center gap-3 py-1.75 pr-3.5 pl-4">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-sm font-semibold text-strong">{name}</span>
              <span title={detail} className="truncate text-xs text-muted">
                {detail}
              </span>
            </div>
            <ModelSelect
              id={`model-${id}`}
              label={`Modelo de ${name}`}
              value={model}
              disabled={!enabled}
              onChange={(next) => choose([id], next)}
            />
          </li>
        ))}
      </ul>
      <ul className="mt-1 grid grid-cols-3 gap-4">
        {models.map(({ id, name, use, price }) => (
          <li key={id} className="flex flex-col gap-0.5 text-xs text-muted">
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
  )
}
