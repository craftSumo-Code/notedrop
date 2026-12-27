import { useEffect, useState } from 'react'
import { summarizes, workingText } from '../../lib/agentViews'
import Robot from './Robot'

type Props = {
  agentName: string
  prompt: string
  startedAt: number | null
}

/** Under the paragraph an agent is working on: what was asked and how it is going. */
export default function LockedRequestRow({
  agentName,
  prompt,
  startedAt
}: Props): React.JSX.Element {
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])

  return (
    <div
      role="group"
      aria-label="Pedido en curso"
      className="flex min-h-[30px] flex-wrap items-center gap-x-2 font-sans text-13 leading-[1.4]"
    >
      {/* In a narrow column the state goes to a second line instead of cutting the prompt short */}
      <span className="flex min-w-0 items-center gap-2">
        <Robot state={summarizes(agentName) ? 'working' : 'blink'} size={20} />
        <span className="truncate font-semibold text-strong" title={prompt}>
          {prompt}
        </span>
      </span>
      <span className="shrink-0 whitespace-nowrap text-agent-300">
        {workingText(agentName, startedAt, now)}
      </span>
    </div>
  )
}
