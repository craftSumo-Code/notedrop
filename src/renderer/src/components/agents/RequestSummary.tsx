import type { AgentRequest } from '../../../../shared/types'
import Robot from './Robot'

/** A request in one line: who takes it, what was asked and where. */
export default function RequestSummary({
  request: { agentName, prompt, line }
}: {
  request: AgentRequest
}): React.JSX.Element {
  return (
    <>
      <Robot state="still" size={20} />
      <span className="max-w-[40%] shrink-0 truncate font-medium text-agent-300">{agentName}</span>
      <span className="min-w-0 flex-1 truncate text-fg" title={prompt}>
        {prompt}
      </span>
      <span className="shrink-0 text-13 text-muted">Línea {line}</span>
    </>
  )
}
