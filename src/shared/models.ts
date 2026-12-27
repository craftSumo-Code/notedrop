export const models = [
  {
    id: 'claude-opus-5-6',
    name: 'Claude Opus 5.6',
    use: 'Entiende mejor lo difícil',
    price: 'US$ 4 y US$ 20'
  },
  {
    id: 'claude-sonnet-5-6',
    name: 'Claude Sonnet 5.6',
    use: 'Equilibra calidad y precio',
    price: 'US$ 2 y US$ 10'
  },
  {
    id: 'claude-haiku-5-5',
    name: 'Claude Haiku 5.5',
    use: 'El más barato, para lo simple',
    price: 'US$ 0,10 y US$ 0,50'
  }
] as const

export type ModelId = (typeof models)[number]['id']

/** Stands for the agent that takes what no other matches: it isn't in the database. */
export const GENERAL_AGENT = 'general'

/** The model chosen for each agent, by its id. */
export type ModelChoices = Partial<Record<string, ModelId>>

export function isModel(value: unknown): value is ModelId {
  return models.some((model) => model.id === value)
}

/** An agent nobody chose a model for uses the one of General. */
export function modelOf(choices: ModelChoices, agentId: string | null): ModelId {
  return (agentId && choices[agentId]) || choices[GENERAL_AGENT] || models[0].id
}
