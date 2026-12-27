import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Update } from '../shared/types'
import { createMacSource, createUpdates, createWindowsSource, isNewer } from './updates'
import type { UpdateSource } from './updates'

const toInstall: Update = { version: '1.2.0', action: 'install', url: 'https://ejemplo/1.2.0' }
const toDownload: Update = { ...toInstall, action: 'download' }

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('isNewer', () => {
  it.each([
    ['1.1.0', '1.0.0', true],
    ['v1.0.1', '1.0.0', true],
    ['1.10.0', '1.9.0', true],
    ['2.0.0', '1.9.9', true],
    ['1.0.0', '1.0.0', false],
    ['1.0.9', '1.1.0', false],
    ['1.2.0-beta.1', '1.0.0', false],
    ['nightly', '1.0.0', false]
  ])('%s frente a %s: %s', (version, current, expected) => {
    expect(isNewer(version, current)).toBe(expected)
  })
})

describe('createMacSource', () => {
  const check = (body: unknown, status = 200): Promise<Update | null> =>
    createMacSource(
      async () => new Response(JSON.stringify(body), { status }),
      '1.0.0',
      'arm64'
    ).check()

  it('ofrece el instalador del procesador de la Mac', async () => {
    const assets = [
      { name: 'notedrop-1.2.0-mac-x64.dmg' },
      { name: 'notedrop-1.2.0-mac-arm64.dmg' }
    ]
    expect(await check({ tag_name: 'v1.2.0', assets })).toEqual({
      version: '1.2.0',
      action: 'download',
      url: 'https://github.com/craftSumo-Code/notedrop/releases/download/v1.2.0/notedrop-1.2.0-mac-arm64.dmg'
    })
  })

  it('sin ese instalador, lleva a la página de la versión', async () => {
    const update = await check({ tag_name: 'v1.2.0', assets: [] })
    expect(update?.url).toBe('https://github.com/craftSumo-Code/notedrop/releases/tag/v1.2.0')
  })

  it('no ofrece la misma versión, ni nada si todavía no se publicó ninguna', async () => {
    expect(await check({ tag_name: 'v1.0.0', assets: [] })).toBeNull()
    expect(await check({ message: 'Not Found' }, 404)).toBeNull()
  })

  it('falla si GitHub no responde bien', async () => {
    await expect(check({}, 403)).rejects.toThrow('403')
  })
})

describe('createWindowsSource', () => {
  it('ofrece la versión recién cuando terminó de descargarse', async () => {
    let finish = (): void => {}
    const downloadPromise = new Promise<void>((resolve) => (finish = resolve))
    const source = createWindowsSource(async () => ({
      checkForUpdates: async () => ({
        isUpdateAvailable: true,
        updateInfo: { version: '1.2.0' },
        downloadPromise
      }),
      once: () => {},
      quitAndInstall: () => {}
    }))
    const offered = vi.fn()
    const checked = source.check().then(offered)

    await vi.advanceTimersByTimeAsync(1000)
    expect(offered).not.toHaveBeenCalled()

    finish()
    await checked
    expect(offered).toHaveBeenCalledWith(
      expect.objectContaining({ version: '1.2.0', action: 'install' })
    )
  })
})

describe('createUpdates', () => {
  const sourceWith = (check: UpdateSource['check']): UpdateSource => ({
    check: vi.fn(check),
    install: vi.fn(async () => {})
  })

  it('si falla la búsqueda, vuelve a probar más tarde', async () => {
    const source = sourceWith(async () => toDownload)
    vi.mocked(source.check).mockRejectedValueOnce(new Error('sin conexión'))
    const onChange = vi.fn()
    const updates = createUpdates(source, vi.fn(), onChange)

    updates.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(updates.current()).toBeNull()

    await vi.advanceTimersByTimeAsync(6 * 60 * 60 * 1000)
    updates.stop()
    expect(onChange).toHaveBeenCalledExactlyOnceWith(toDownload)
  })

  it('no vuelve a buscar con una versión ya descargada', async () => {
    const source = sourceWith(async () => toInstall)
    const updates = createUpdates(source, vi.fn(), vi.fn())

    updates.start()
    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000)
    updates.stop()
    expect(source.check).toHaveBeenCalledOnce()
  })

  it('si no se puede instalar, ofrece la descarga', async () => {
    const source = sourceWith(async () => toInstall)
    vi.mocked(source.install).mockRejectedValue(new Error('bloqueado'))
    const openUrl = vi.fn(async () => {})
    const updates = createUpdates(source, openUrl, vi.fn())

    updates.start()
    await vi.advanceTimersByTimeAsync(0)
    updates.stop()
    await updates.apply()
    expect(updates.current()).toEqual(toDownload)
    expect(openUrl).not.toHaveBeenCalled()

    await updates.apply()
    expect(openUrl).toHaveBeenCalledWith(toInstall.url)
  })
})
