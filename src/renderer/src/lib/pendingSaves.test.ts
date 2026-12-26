import { describe, expect, it } from 'vitest'
import type { NoteChanges } from '../../../shared/types'
import { createPendingSaves } from './pendingSaves'

const v1 = { title: 'Nota', body: 'uno' }
const v2 = { title: 'Nota', body: 'dos' }

const ok = async (): Promise<void> => {}
const fail = async (): Promise<void> => {
  throw new Error('disco lleno')
}

describe('createPendingSaves', () => {
  it('al guardar bien, no queda nada pendiente', async () => {
    const pending = createPendingSaves<NoteChanges>()
    pending.set('a', v1)
    expect(await pending.flush(ok)).toBe(true)
    expect(pending.get('a')).toBeUndefined()
  })

  it('si falla una nota, solo esa sigue pendiente', async () => {
    const pending = createPendingSaves<NoteChanges>()
    pending.set('a', v1)
    pending.set('b', v2)
    expect(await pending.flush((id) => (id === 'a' ? fail() : ok()))).toBe(false)
    expect(pending.get('a')).toBe(v1)
    expect(pending.get('b')).toBeUndefined()
  })

  it('lo escrito mientras se guardaba sigue pendiente', async () => {
    const pending = createPendingSaves<NoteChanges>()
    pending.set('a', v1)
    const saving = pending.flush(ok)
    pending.set('a', v2)
    expect(await saving).toBe(true)
    expect(pending.get('a')).toBe(v2)
  })

  it('no avisa del fallo de una versión que ya fue reemplazada', async () => {
    const pending = createPendingSaves<NoteChanges>()
    pending.set('a', v1)
    const saving = pending.flush(fail)
    pending.set('a', v2)
    expect(await saving).toBe(true)
    expect(pending.get('a')).toBe(v2)
  })

  it('al cerrar vuelve a guardar lo que aún no se confirmó', async () => {
    const pending = createPendingSaves<NoteChanges>()
    pending.set('a', v1)
    const saving = pending.flush(ok)
    const saved: string[] = []
    const result = pending.flushSync((id, changes) => {
      saved.push(`${id}:${changes.body}`)
      return true
    })
    expect(result).toBe(true)
    expect(saved).toEqual(['a:uno'])
    await saving
  })

  it('al cerrar, si falla una nota, guarda las demás y avisa', () => {
    const pending = createPendingSaves<NoteChanges>()
    pending.set('a', v1)
    pending.set('b', v2)
    expect(pending.flushSync((id) => id === 'b')).toBe(false)
    expect(pending.get('a')).toBe(v1)
    expect(pending.get('b')).toBeUndefined()
  })

  it('drop descarta las notas borradas', () => {
    const pending = createPendingSaves<NoteChanges>()
    pending.set('a', v1)
    pending.drop(['a'])
    expect(pending.flushSync(() => false)).toBe(true)
  })

  it('un guardado espera al que está en curso y después guarda lo más nuevo', async () => {
    const pending = createPendingSaves<NoteChanges>()
    const started: string[] = []
    const finish: (() => void)[] = []
    const save = (_id: string, { body }: NoteChanges): Promise<void> => {
      started.push(body)
      return new Promise((resolve) => finish.push(resolve))
    }

    pending.set('a', v1)
    const first = pending.flush(save)
    await Promise.resolve()
    pending.set('a', v2)
    const second = pending.flush(save)
    await new Promise((resolve) => setTimeout(resolve))
    expect(started).toEqual(['uno'])
    expect(pending.values()).toEqual([v2])

    finish[0]()
    await first
    await new Promise((resolve) => setTimeout(resolve))
    expect(started).toEqual(['uno', 'dos'])

    finish[1]()
    expect(await second).toBe(true)
    expect(pending.values()).toEqual([])
  })

  it('sin nada nuevo, quien espera se entera de si falló el guardado en curso', async () => {
    const pending = createPendingSaves<NoteChanges>()
    pending.set('a', v1)
    const first = pending.flush(fail)
    const second = pending.flush(fail)
    expect(await first).toBe(false)
    expect(await second).toBe(false)
    expect(await pending.flush(ok)).toBe(true)
  })
})
