import { createElement } from 'react'
import type { IconProps } from '@phosphor-icons/react'
import type { NotebookIcon as NotebookIconName } from '../../../shared/types'
import { notebookIcon } from '../lib/notebookIcons'

type Props = IconProps & { icon: NotebookIconName | null }

/** Renders a notebook's Phosphor icon (the book when it has none). */
export default function NotebookIcon({ icon, ...props }: Props): React.JSX.Element {
  return createElement(notebookIcon(icon), props)
}
