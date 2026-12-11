import {
  BookIcon,
  BroomIcon,
  BugIcon,
  CubeIcon,
  DiamondIcon,
  FlaskIcon,
  GaugeIcon,
  MagicWandIcon,
  MegaphoneIcon,
  SignpostIcon,
  TestTubeIcon
} from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import type { NotebookIcon } from '../../../shared/types'

const icons: Record<NotebookIcon, Icon> = {
  cube: CubeIcon,
  'magic-wand': MagicWandIcon,
  bug: BugIcon,
  gauge: GaugeIcon,
  flask: FlaskIcon,
  diamond: DiamondIcon,
  'test-tube': TestTubeIcon,
  broom: BroomIcon,
  megaphone: MegaphoneIcon,
  signpost: SignpostIcon
}

/** Phosphor component for a notebook; notebooks without an icon use the book. */
export function notebookIcon(icon: NotebookIcon | null): Icon {
  return icon ? icons[icon] : BookIcon
}
