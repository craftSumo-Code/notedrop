import { useState } from 'react'
import type { Note, Notebook } from '../../../shared/types'
import { childrenOf, flattenTree, withoutNotebook } from '../lib/notebooks'
import FormDialog from './FormDialog'

type Props = {
  notebook: Notebook
  notebooks: Notebook[]
  /** The ones directly in the notebook, including those in the trash. */
  notes: Note[]
  onDelete: (notesTo?: string) => Promise<boolean>
  onClose: () => void
}

export default function DeleteNotebookDialog({
  notebook,
  notebooks,
  notes,
  onDelete,
  onClose
}: Props): React.JSX.Element {
  const targets = flattenTree(withoutNotebook(notebooks, notebook.id))
  const [target, setTarget] = useState(targets[0]?.notebook.id ?? '')
  const parent = notebooks.find((nb) => nb.id === notebook.parentId)
  const children = childrenOf(notebooks, notebook.id)
  const trashed = notes.filter((n) => n.deletedAt !== null).length
  const noteCount =
    (notes.length === 1 ? '1 nota' : `${notes.length} notas`) +
    (trashed > 0 ? ` (${trashed} en la papelera)` : '')
  const childCount = children.length === 1 ? '1 notebook' : `${children.length} notebooks`

  return (
    <FormDialog
      title={
        <>
          Borrar <span className="text-accent-300">{notebook.name}</span>
        </>
      }
      submitLabel="Borrar"
      danger
      failedMessage="No se pudo borrar el notebook."
      onSubmit={() => onDelete(parent || notes.length === 0 ? undefined : target)}
      onClose={onClose}
    >
      <p>
        {notes.length === 0 && children.length === 0
          ? 'El notebook está vacío.'
          : 'Se borra solo el notebook. Lo que tiene adentro se conserva:'}
      </p>
      {(notes.length > 0 || children.length > 0) && (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-muted">
          {notes.length > 0 && (
            <li>
              {noteCount}: {parent ? `a ${parent.name}` : 'al notebook que elijas'}
            </li>
          )}
          {children.length > 0 && (
            <li>
              {childCount} de adentro: {parent ? `a ${parent.name}` : 'a la raíz'}
            </li>
          )}
        </ul>
      )}
      {!parent && notes.length > 0 && (
        <label className="flex flex-col gap-2 text-xs font-semibold text-muted">
          Mover las notas a
          <select
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm font-normal text-fg
              outline-none focus:border-focus"
          >
            {targets.map(({ notebook: nb, depth }) => (
              <option key={nb.id} value={nb.id}>
                {'\u00a0'.repeat(depth * 4) + nb.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </FormDialog>
  )
}
