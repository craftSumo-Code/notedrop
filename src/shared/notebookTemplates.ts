import { productExamples, projectTaskExamples } from './notebookExamples'
import type { NotebookExample } from './notebookExamples'
import type { NotebookIcon, NoteStatus } from './types'

export type NotebookTemplate = {
  id: string
  name: string
  description: string
  icon: NotebookIcon
  notebooks: { name: string; icon: NotebookIcon; example: NotebookExample }[]
  /** Example notes of the notebook itself, which opens as a board. */
  board?: { status: NoteStatus; example: NotebookExample }[]
  tags: string[]
}

export const notebookTemplates: NotebookTemplate[] = [
  {
    id: 'product-development',
    name: 'Desarrollo de producto',
    description: 'Planificá features, seguí los bugs y mantené ordenado el trabajo de un producto.',
    icon: 'cube',
    notebooks: [
      { name: 'Features', icon: 'magic-wand', example: productExamples.features },
      { name: 'Bugs', icon: 'bug', example: productExamples.bugs },
      { name: 'Performance', icon: 'gauge', example: productExamples.performance },
      { name: 'Experiments', icon: 'flask', example: productExamples.experiments },
      { name: 'Refactoring', icon: 'diamond', example: productExamples.refactoring },
      { name: 'Testing', icon: 'test-tube', example: productExamples.testing },
      { name: 'Chores', icon: 'broom', example: productExamples.chores },
      { name: 'Release Notes', icon: 'megaphone', example: productExamples.releaseNotes },
      { name: 'Decisions', icon: 'signpost', example: productExamples.decisions }
    ],
    tags: ['Web', 'Server', 'Mobile', 'Docs', 'Security', 'Important']
  },
  {
    id: 'project-tasks',
    name: 'Tareas de un proyecto',
    description: 'Un tablero con una nota por tarea, que pasa de columna a medida que avanza.',
    icon: 'kanban',
    notebooks: [],
    board: [
      { status: 'none', example: projectTaskExamples.todo },
      { status: 'active', example: projectTaskExamples.doing },
      { status: 'onHold', example: projectTaskExamples.waiting },
      { status: 'completed', example: projectTaskExamples.done }
    ],
    tags: ['Urgente', 'Bloqueada', 'Esperando respuesta']
  }
]

export function findTemplate(id: string): NotebookTemplate | undefined {
  return notebookTemplates.find((t) => t.id === id)
}
