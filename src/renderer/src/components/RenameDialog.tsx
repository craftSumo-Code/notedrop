import { useState } from 'react'
import FormDialog from './FormDialog'

type Props = {
  label: string
  name: string
  failedMessage: string
  onRename: (name: string) => Promise<boolean>
  onClose: () => void
}

export default function RenameDialog({
  label,
  name,
  failedMessage,
  onRename,
  onClose
}: Props): React.JSX.Element {
  const [value, setValue] = useState(name)

  return (
    <FormDialog
      title={
        <>
          Renombrar <span className="text-accent-300">{name}</span>
        </>
      }
      submitLabel="Renombrar"
      canSubmit={!!value.trim()}
      failedMessage={failedMessage}
      onSubmit={() => onRename(value)}
      onClose={onClose}
    >
      <input
        autoFocus
        aria-label={label}
        value={value}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setValue(e.target.value)}
        className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg outline-none
          focus:border-focus"
      />
    </FormDialog>
  )
}
