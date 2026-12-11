import type { NotebookIcon } from './types'

export type NotebookTemplate = {
  id: string
  name: string
  description: string
  icon: NotebookIcon
  notebooks: { name: string; icon: NotebookIcon }[]
  tags: string[]
}

export const notebookTemplates: NotebookTemplate[] = [
  {
    id: 'product-development',
    name: 'Desarrollo de producto',
    description: 'Planificá features, seguí los bugs y mantené ordenado el trabajo de un producto.',
    icon: 'cube',
    notebooks: [
      { name: 'Features', icon: 'magic-wand' },
      { name: 'Bugs', icon: 'bug' },
      { name: 'Performance', icon: 'gauge' },
      { name: 'Experiments', icon: 'flask' },
      { name: 'Refactoring', icon: 'diamond' },
      { name: 'Testing', icon: 'test-tube' },
      { name: 'Chores', icon: 'broom' },
      { name: 'Release Notes', icon: 'megaphone' },
      { name: 'Decisions', icon: 'signpost' }
    ],
    tags: ['Web', 'Server', 'Mobile', 'Docs', 'Security', 'Important']
  }
]

export function findTemplate(id: string): NotebookTemplate | undefined {
  return notebookTemplates.find((t) => t.id === id)
}
