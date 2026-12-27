import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { AgentRequest, Note, Notebook } from '../../../../shared/types'
import NoteGroupList from './NoteGroupList'

const notebooks: Notebook[] = [
  { id: 'work', name: 'Trabajo', parentId: null, icon: null, inbox: false },
  { id: 'clients', name: 'Clientes', parentId: 'work', icon: null, inbox: false }
]

function note(title: string): Note {
  return {
    id: 'n',
    title,
    body: '',
    notebookId: 'clients',
    notebook: 'Clientes',
    tags: [],
    favorite: false,
    status: 'none',
    deletedAt: null,
    createdAt: 0,
    updatedAt: 0
  }
}

const request = (prompt: string): AgentRequest => ({
  id: prompt,
  noteId: 'n',
  agentId: null,
  agentName: 'General',
  prompt,
  line: 1,
  original: 'Texto del párrafo',
  result: null,
  error: null,
  status: 'draft',
  startedAt: null,
  durationMs: null,
  finishedAt: null,
  createdAt: 0,
  updatedAt: 0
})

function render(prompts: string[], title = 'Plan'): string {
  return renderToStaticMarkup(
    createElement(NoteGroupList, {
      groups: [{ note: note(title), requests: prompts.map(request) }],
      notebooks,
      onOpenNote: () => {},
      renderRow: (r) => r.prompt,
      renderDetail: (r) => r.original,
      renderBelow: (r) => `debajo de ${r.prompt}`
    })
  )
}

const guides = (html: string): string[] =>
  Array.from(html.matchAll(/data-guide="(\w+)"/g), ([, kind]) => kind)

describe('lista de pedidos por nota', () => {
  it('la línea guía pasa por cada renglón y termina en curva en el último', () => {
    expect(guides(render(['uno', 'dos', 'tres']))).toEqual(['line', 'line', 'elbow'])
  })

  it('con un solo pedido hay solo la curva', () => {
    expect(guides(render(['uno']))).toEqual(['elbow'])
  })

  it('arranca con la nota desplegada y los renglones cerrados', () => {
    const html = render(['uno'])

    expect(html).toContain('aria-label="Plegar Plan"')
    expect(html).toContain('aria-expanded="true"')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('debajo de uno')
    expect(html).not.toContain('Texto del párrafo')
  })

  it('muestra la ruta completa del notebook y nombra las notas sin título', () => {
    const html = render(['uno'], '')

    expect(html).toContain('Trabajo › Clientes')
    expect(html).toContain('>Sin título</button>')
  })
})
