import type { Update } from '../shared/types'

const REPO = 'craftSumo-Code/notedrop'
const CHECK_EVERY = 6 * 60 * 60 * 1000
const CHECK_TIMEOUT = 15_000

/** Where the new versions come from, which depends on the system. */
export type UpdateSource = {
  /** Returns the new version once it can be offered, or null if there is none. */
  check: () => Promise<Update | null>
  /** Closes the app and installs what `check` downloaded; rejects if it couldn't start. */
  install: () => Promise<void>
}

type Release = { tag_name: string; assets: { name: string }[] }

/** The part of electron-updater that is used. */
export type Updater = {
  checkForUpdates: () => Promise<{
    isUpdateAvailable: boolean
    updateInfo: { version: string }
    downloadPromise?: Promise<unknown> | null
  } | null>
  once: (event: 'error', listener: (error: Error) => void) => unknown
  quitAndInstall: (isSilent: boolean, isForceRunAfter: boolean) => void
}

const versionPattern = /^v?(\d+)\.(\d+)\.(\d+)$/

function versionParts(version: string): number[] | null {
  return versionPattern.exec(version)?.slice(1).map(Number) ?? null
}

/** Only for versions like 1.2.0: anything else is never newer. */
export function isNewer(version: string, current: string): boolean {
  const a = versionParts(version)
  const b = versionParts(current)
  if (!a || !b) return false
  const i = a.findIndex((part, index) => part !== b[index])
  return i !== -1 && a[i] > b[i]
}

/** The page of a version, with its installers. */
export function releasePage(version: string): string {
  return `https://github.com/${REPO}/releases/tag/v${version}`
}

/**
 * macOS only lets signed apps replace themselves, so there the app just finds out about the new
 * version. GitHub leaves drafts out of `latest`.
 */
export function createMacSource(
  fetchUrl: (url: string, init: RequestInit) => Promise<Response>,
  current: string,
  arch: string
): UpdateSource {
  return {
    check: async () => {
      const response = await fetchUrl(`https://api.github.com/repos/${REPO}/releases/latest`, {
        headers: { accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(CHECK_TIMEOUT)
      })
      // Nothing has been published yet
      if (response.status === 404) return null
      if (!response.ok) throw new Error(`GitHub respondió ${response.status}`)

      const { tag_name: tag, assets } = (await response.json()) as Release
      if (!isNewer(tag, current)) return null
      const version = tag.replace(/^v/, '')
      const file = `notedrop-${version}-mac-${arch}.dmg`
      const url = assets.some(({ name }) => name === file)
        ? `https://github.com/${REPO}/releases/download/${tag}/${file}`
        : releasePage(version)
      return { version, action: 'download', url }
    },
    install: () => Promise.reject(new Error('En macOS la versión nueva se instala a mano'))
  }
}

/** The updater checks that the download is identical to the published file. */
export function createWindowsSource(loadUpdater: () => Promise<Updater>): UpdateSource {
  return {
    check: async () => {
      const result = await (await loadUpdater()).checkForUpdates()
      if (!result?.isUpdateAvailable) return null
      await result.downloadPromise
      const { version } = result.updateInfo
      return { version, action: 'install', url: releasePage(version) }
    },
    install: async () => {
      const updater = await loadUpdater()
      await new Promise<void>((_, reject) => {
        // It only settles if it fails: otherwise the app closes
        updater.once('error', reject)
        updater.quitAndInstall(true, true)
      })
    }
  }
}

export type Updates = {
  current: () => Update | null
  start: () => void
  stop: () => void
  /** Installs the new version or opens its download. */
  apply: () => Promise<void>
}

export function createUpdates(
  source: UpdateSource | null,
  openUrl: (url: string) => Promise<void>,
  onChange: (update: Update) => void
): Updates {
  let update: Update | null = null
  let timer: ReturnType<typeof setInterval> | undefined
  let checking = false

  const change = (next: Update): void => {
    update = next
    onChange(next)
  }

  const check = async (): Promise<void> => {
    // What was downloaded stays until it is installed: checking again could replace the file
    if (!source || checking || update?.action === 'install') return
    checking = true
    try {
      const found = await source.check()
      if (found && found.version !== update?.version) change(found)
    } catch (error) {
      // Without a connection, for example: the next check tries again
      console.error('No se pudo buscar una versión nueva', error)
    } finally {
      checking = false
    }
  }

  return {
    current: () => update,
    start: () => {
      if (!source) return
      void check()
      timer = setInterval(check, CHECK_EVERY)
    },
    stop: () => clearInterval(timer),
    apply: async () => {
      if (!update) return
      if (update.action === 'install' && source) {
        try {
          await source.install()
        } catch (error) {
          console.error('No se pudo instalar la versión nueva', error)
          change({ ...update, action: 'download' })
        }
        return
      }
      await openUrl(update.url)
    }
  }
}
