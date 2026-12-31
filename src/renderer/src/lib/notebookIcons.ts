import {
  BookIcon,
  BroomIcon,
  BugIcon,
  CheckCircleIcon,
  CubeIcon,
  DiamondIcon,
  EyeIcon,
  FlaskIcon,
  GaugeIcon,
  KanbanIcon,
  LightbulbIcon,
  ListChecksIcon,
  MagicWandIcon,
  MegaphoneIcon,
  PlayCircleIcon,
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
  signpost: SignpostIcon,
  kanban: KanbanIcon,
  lightbulb: LightbulbIcon,
  'list-checks': ListChecksIcon,
  play: PlayCircleIcon,
  eye: EyeIcon,
  check: CheckCircleIcon
}

/** Phosphor component for a notebook; notebooks without an icon use the book. */
export function notebookIcon(icon: NotebookIcon | null): Icon {
  return icon ? icons[icon] : BookIcon
}
