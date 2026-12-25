import { describe, expect, it } from 'vitest'
import { createSaveQueue } from './saveQueue'

/** A write that finishes only when the test says so. */
function writer(): {
  write: (item: string) => Promise<void>
  started: string[]
  finish: (error?: Error) => Promise<void>
} {
  const started: string[] = []
  const pending: ((error?: Error) => void)[] = []
  return {
    started,
    write: (item) => {
      started.push(item)
      return new Promise((resolve, reject) => {
        pending.push((error) => (error ? reject(error) : resolve()))
      })
    },
    finish: async (error) => {
      pending.shift()!(error)
      await new Promise((resolve) => setTimeout(resolve))
    }
  }
}

function watch(promise: Promise<void>): { state: string } {
  const result = { state: 'esperando' }
  promise.then(
    () => (result.state = 'listo'),
    () => (result.state = 'falló')
  )
  return result
}

describe('cola de guardado', () => {
  it('sin nada que guardar ni en curso, termina enseguida', async () => {
    const { write, started } = writer()

    await createSaveQueue<string>().flush(null, write)

    expect(started).toEqual([])
  })

  it('sin nada nuevo, espera al guardado en curso', async () => {
    const queue = createSaveQueue<string>()
    const { write, finish } = writer()
    queue.flush('uno', write)
    const second = watch(queue.flush(null, write))
    await Promise.resolve()

    expect(second.state).toBe('esperando')
    expect(queue.underWay()).toEqual(['uno'])
    await finish()
    expect(second.state).toBe('listo')
    expect(queue.underWay()).toEqual([])
  })

  it('escribe de a uno, en orden, y avisa cuando está todo', async () => {
    const queue = createSaveQueue<string>()
    const { write, started, finish } = writer()
    queue.flush('uno', write)
    const second = watch(queue.flush('dos', write))

    expect(started).toEqual(['uno'])
    expect(queue.underWay()).toEqual(['uno', 'dos'])
    await finish()
    expect(started).toEqual(['uno', 'dos'])
    expect(second.state).toBe('esperando')
    await finish()
    expect(second.state).toBe('listo')
  })

  it('quien espera un guardado que falla se entera, y el siguiente se escribe igual', async () => {
    const queue = createSaveQueue<string>()
    const { write, started, finish } = writer()
    const first = watch(queue.flush('uno', write))
    const waiting = watch(queue.flush(null, write))

    await finish(new Error('sin disco'))
    expect(first.state).toBe('falló')
    expect(waiting.state).toBe('falló')

    const next = watch(queue.flush('dos', write))
    expect(started).toEqual(['uno', 'dos'])
    await finish()
    expect(next.state).toBe('listo')
  })
})
