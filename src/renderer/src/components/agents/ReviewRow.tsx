import { CheckIcon } from '@phosphor-icons/react'
import Proposal from './Proposal'

type Props = {
  prompt: string
  result: string
  enabled: boolean
  onAccept: () => Promise<void>
  onDiscard: () => Promise<void>
}

/** Under a locked paragraph: what was asked and the text proposed for it. */
export default function ReviewRow({ prompt, ...proposal }: Props): React.JSX.Element {
  return (
    <div
      role="group"
      aria-label="Pedido para revisar"
      className="pb-2 font-sans text-13 leading-[1.4]"
    >
      <Proposal
        header={
          <>
            <span className="flex min-w-0 items-center gap-2">
              <CheckIcon
                aria-hidden="true"
                size={15}
                weight="bold"
                className="shrink-0 text-ready"
              />
              <span className="truncate font-semibold text-strong" title={prompt}>
                {prompt}
              </span>
            </span>
            <span className="shrink-0 whitespace-nowrap text-ready">listo para revisar</span>
          </>
        }
        {...proposal}
      />
    </div>
  )
}
