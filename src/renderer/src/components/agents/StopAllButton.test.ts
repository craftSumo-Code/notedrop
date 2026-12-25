import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import StopAllButton from './StopAllButton'

const render = (working: number): string =>
  renderToStaticMarkup(
    createElement(StopAllButton, { working, opens: 'down', onStop: async () => {} })
  )

describe('el ícono de detener todo', () => {
  it('no aparece sin agentes trabajando', () => {
    expect(render(0)).toBe('')
  })

  it('con agentes trabajando aparece con su nombre y el cuadro cerrado', () => {
    const html = render(2)

    expect(html).toContain('aria-label="Detener todo"')
    expect(html).toContain('data-tooltip="Detener todo"')
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain('role="dialog"')
  })
})
