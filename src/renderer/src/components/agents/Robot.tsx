export type RobotState = 'still' | 'blink' | 'working'

// Paths and resting frames come from the design; assets/robot.css moves them
const eyes = [
  { className: 'l1', x: 9.6 },
  { className: 'l2', x: 14.4 }
]

const lines = [
  { className: 'sA', x: 9.7, y: 16.4, dash: 2.4, opacity: 1 },
  { className: 'sB', x: 11.9, y: 16.4, dash: 2.4, opacity: 1 },
  { className: 'sC', x: 9.7, y: 16.4, dash: 3.22, opacity: 0 }
]

type Props = { state: RobotState; size: number }

export default function Robot({ state, size }: Props): React.JSX.Element {
  return (
    <svg
      aria-hidden="true"
      data-robot={state}
      className={`robot robot-${state} shrink-0 overflow-visible text-agent-300`}
      width={size}
      height={size}
      viewBox="2 6.4 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={0.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="5.8" y="11" width="12.4" height="10.8" rx="1" />
      <path d="M3.6 15v2.8M20.4 15v2.8" />
      {state === 'working'
        ? lines.map((line) => (
            <path
              key={line.className}
              className={line.className}
              d="M0 0h20"
              style={{
                transform: `translate(${line.x}px, ${line.y}px)`,
                strokeDasharray: `${line.dash} 100`,
                opacity: line.opacity
              }}
            />
          ))
        : eyes.map((eye) => (
            <path
              key={eye.className}
              className={eye.className}
              d="M0 0h12"
              style={{
                transform: `translate(${eye.x}px, 16.2px)`,
                strokeDasharray: '0.01 40',
                strokeWidth: 'var(--e)'
              }}
            />
          ))}
    </svg>
  )
}
