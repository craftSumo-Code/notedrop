import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { describe, expect, it } from 'vitest'
import { emptyTasks } from './emptyTasks'

function render(body: string, plugins = [remarkGfm, emptyTasks]): string {
  return renderToStaticMarkup(createElement(Markdown, { remarkPlugins: plugins }, body))
}

describe('emptyTasks', () => {
  it('dibuja la casilla de una tarea sin texto', () => {
    expect(render('- [ ] ')).toContain('<input type="checkbox" disabled=""/></li>')
    expect(render('- a\n  1. [x]')).toContain(
      '<input type="checkbox" disabled="" checked=""/></li>'
    )
  })

  it('deja como están las tareas con texto y los corchetes que no son una casilla', () => {
    for (const body of [
      '- [ ] a',
      '- [ ] [x]',
      '- [x] [ ]',
      '- \\[ ]',
      '- \\[x\\]',
      '- a [ ]',
      '[ ]'
    ]) {
      expect(render(body)).toBe(render(body, [remarkGfm]))
    }
  })
})
