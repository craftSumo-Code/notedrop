import type { ModelChoices, ModelId } from '../../../../shared/models'
import type { Agent, ApiKeyStatus, SaveKeyResult } from '../../../../shared/types'
import KeySection from './KeySection'
import ModelsSection from './ModelsSection'

export type ApiActions = {
  onSaveKey: (key: string) => Promise<SaveKeyResult>
  onRemoveKey: () => Promise<void>
  onChangeModel: (agentIds: string[], model: ModelId) => Promise<void>
}

type Props = ApiActions & {
  agents: Agent[]
  apiKey: ApiKeyStatus
  models: ModelChoices
}

export default function ApiSection({
  agents,
  apiKey,
  models,
  onSaveKey,
  onRemoveKey,
  onChangeModel
}: Props): React.JSX.Element {
  return (
    <div className="flex flex-col gap-5.5">
      <KeySection status={apiKey} onSave={onSaveKey} onRemove={onRemoveKey} />
      <ModelsSection
        agents={agents}
        choices={models}
        enabled={apiKey !== 'none'}
        onChange={onChangeModel}
      />
    </div>
  )
}
