import { useEffect, useState } from 'react'
import { CheckIcon } from '@phosphor-icons/react'
import { summarizes, workingText } from '../../lib/agentViews'
import Robot from './Robot'

type Props = {
  status: 'working' | 'review'
  agentName: string
  prompt: string
  startedAt: number | null
}

/** Under a locked paragraph: what was asked and how it is going. */
export default function LockedRequestRow({
  status,
  agentName,
  prompt,
  startedAt
}: Props): React.JSX.Element {
  const working = status === 'working'
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    if (!working) return
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [working])

  return (
    <div
      role="group"
      aria-label={working ? 'Pedido en curso' : 'Pedido para revisar'}
      className="flex min-h-[30px] flex-wrap items-center gap-x-2 font-sans text-13 leading-[1.4]"
    >
      {/* In a narrow column the state goes to a second line instead of cutting the prompt short */}
      <span className="flex min-w-0 items-center gap-2">
        {working ? (
          <Robot state={summarizes(agentName) ? 'working' : 'blink'} size={20} />
        ) : (
          <CheckIcon aria-hidden="true" size={15} weight="bold" className="shrink-0 text-ready" />
        )}
        <span className="truncate font-semibold text-strong" title={prompt}>
          {prompt}
        </span>
      </span>
      <span className={`shrink-0 whitespace-nowrap ${working ? 'text-agent-300' : 'text-ready'}`}>
        {working ? workingText(agentName, startedAt, now) : 'listo para revisar'}
      </span>
    </div>
  )
}
