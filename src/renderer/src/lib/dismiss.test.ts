import { describe, expect, it, vi } from 'vitest'
import { watchDismiss } from './dismiss'

function setup(inside: boolean): {
  source: EventTarget
  onEscape: ReturnType<typeof vi.fn<() => void>>
  onOutside: ReturnType<typeof vi.fn<() => void>>
  stop: () => void
} {
  const source = new EventTarget()
  const onEscape = vi.fn<() => void>()
  const onOutside = vi.fn<() => void>()
  const stop = watchDismiss(source, { contains: () => inside, onEscape, onOutside })
  return { source, onEscape, onOutside, stop }
}

const press = (source: EventTarget, key: string): Event => {
  const event = Object.assign(new Event('keydown', { cancelable: true }), { key })
  source.dispatchEvent(event)
  return event
}

describe('cerrar un cuadro', () => {
  it('Escape lo cierra y no llega a nadie más como acción', () => {
    const { source, onEscape, onOutside } = setup(true)

    expect(press(source, 'Escape').defaultPrevented).toBe(true)
    expect(onEscape).toHaveBeenCalledTimes(1)
    expect(onOutside).not.toHaveBeenCalled()
  })

  it('las demás teclas no lo cierran', () => {
    const { source, onEscape } = setup(true)

    for (const key of ['Enter', 'Tab', ' ']) {
      expect(press(source, key).defaultPrevented).toBe(false)
    }
    expect(onEscape).not.toHaveBeenCalled()
  })

  it('tocar afuera lo cierra y tocar adentro no', () => {
    const outside = setup(false)
    const inside = setup(true)

    outside.source.dispatchEvent(new Event('pointerdown'))
    inside.source.dispatchEvent(new Event('pointerdown'))

    expect(outside.onOutside).toHaveBeenCalledTimes(1)
    expect(inside.onOutside).not.toHaveBeenCalled()
  })

  it('una vez cerrado deja de escuchar', () => {
    const { source, onEscape, onOutside, stop } = setup(false)
    stop()

    press(source, 'Escape')
    source.dispatchEvent(new Event('pointerdown'))

    expect(onEscape).not.toHaveBeenCalled()
    expect(onOutside).not.toHaveBeenCalled()
  })
})
