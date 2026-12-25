export default function SendAllButton({ onClick }: { onClick: () => void }): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-[34px] shrink-0 rounded-md bg-agent-500 px-3.5 text-13 font-semibold whitespace-nowrap
        text-agent-500-fg focus-visible:outline-2 focus-visible:outline-focus"
    >
      Enviar todo
    </button>
  )
}
