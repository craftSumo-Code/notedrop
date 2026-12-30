import { EditorView, placeholder } from '@codemirror/view'
import type { Extension } from '@codemirror/state'

function hint(): HTMLElement {
  const text = document.createElement('span')
  const key = document.createElement('span')
  key.className = 'cm-hint-key'
  key.textContent = '/'
  text.append('Escribí ', key, ' para ver los comandos')
  return text
}

/** Tells about the "/" menu while the note has no text. It is not part of the note. */
export const emptyHint: Extension = [
  placeholder(hint),
  // The hint itself is hidden from screen readers
  EditorView.contentAttributes.of({ 'aria-placeholder': 'Escribí / para ver los comandos' })
]
