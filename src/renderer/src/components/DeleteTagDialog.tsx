import type { Tag } from '../../../shared/types'
import FormDialog from './FormDialog'

type Props = {
  tag: Tag
  noteCount: number
  onDelete: () => Promise<boolean>
  onClose: () => void
}

export default function DeleteTagDialog({
  tag,
  noteCount,
  onDelete,
  onClose
}: Props): React.JSX.Element {
  return (
    <FormDialog
      title={
        <>
          Borrar <span className="text-accent-300">{tag.name}</span>
        </>
      }
      submitLabel="Borrar"
      danger
      failedMessage="No se pudo borrar la etiqueta."
      onSubmit={onDelete}
      onClose={onClose}
    >
      <p>
        {noteCount === 0
          ? 'Ninguna nota tiene esta etiqueta.'
          : `Se quita de ${noteCount === 1 ? '1 nota' : `${noteCount} notas`}. Las notas no se borran.`}
      </p>
    </FormDialog>
  )
}
