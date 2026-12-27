import { existsSync, mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createKeyStore } from './apiKey'
import type { Cipher } from './apiKey'

const reversed = (text: string): string => [...text].reverse().join('')

function cipher(available = true): Cipher {
  return {
    available: () => available,
    encrypt: (text) => Buffer.from(reversed(text)),
    decrypt: (data) => reversed(data.toString())
  }
}

describe('clave de API', () => {
  let dir: string
  let path: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'notedrop-'))
    path = join(dir, 'clave')
  })

  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  it('se guarda cifrada y se lee al volver a abrir', () => {
    expect(createKeyStore(path, cipher()).status()).toBe('none')

    const store = createKeyStore(path, cipher())
    store.save('sk-ant-uno')
    expect(store.status()).toBe('saved')
    expect(readFileSync(path, 'utf8')).toBe('onu-tna-ks')

    const reopened = createKeyStore(path, cipher())
    expect(reopened.status()).toBe('saved')
    expect(reopened.read()).toBe('sk-ant-uno')
  })

  it('cambiarla y quitarla vale en el momento', () => {
    const store = createKeyStore(path, cipher())
    store.save('sk-ant-uno')
    store.read()
    store.save('sk-ant-dos')
    expect(store.read()).toBe('sk-ant-dos')

    store.remove()
    expect(store.status()).toBe('none')
    expect(existsSync(path)).toBe(false)
    expect(() => store.read()).toThrow()
    store.remove()
  })

  it('saber si hay una no la descifra', () => {
    createKeyStore(path, cipher()).save('sk-ant-uno')
    const decrypt = vi.fn()

    expect(createKeyStore(path, { ...cipher(), decrypt }).status()).toBe('saved')
    expect(decrypt).not.toHaveBeenCalled()
  })

  it('si el sistema no puede cifrar, queda en memoria y no toca el disco', () => {
    createKeyStore(path, cipher()).save('sk-ant-vieja')
    const store = createKeyStore(path, cipher(false))
    store.save('sk-ant-uno')

    expect(store.status()).toBe('session')
    expect(store.read()).toBe('sk-ant-uno')
    expect(existsSync(path)).toBe(false)
    expect(createKeyStore(path, cipher(false)).status()).toBe('none')
  })

  it('avisa si no se puede descifrar, como la de otra computadora', () => {
    createKeyStore(path, cipher()).save('sk-ant-uno')
    const broken = createKeyStore(path, {
      ...cipher(),
      decrypt: () => {
        throw new Error('otra computadora')
      }
    })
    expect(() => broken.read()).toThrow('otra computadora')
  })
})
