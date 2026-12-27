import { existsSync, readFileSync, rmSync, writeFileSync } from 'fs'
import type { ApiKeyStatus } from '../../shared/types'

/** Encrypts with what the system offers. */
export type Cipher = {
  available: () => boolean
  encrypt: (text: string) => Buffer
  decrypt: (data: Buffer) => string
}

export type KeyStore = {
  /** Doesn't touch the cipher: on macOS that can ask for the password of the keychain. */
  status: () => ApiKeyStatus
  /** Fails if there is no key or it can't be decrypted, as when it comes from another computer. */
  read: () => string
  save: (key: string) => void
  remove: () => void
}

/**
 * Keeps the API key encrypted in a file of its own, out of the database of the notes. If the
 * system can't encrypt, it never reaches the disk: it is kept in memory until the app closes.
 */
export function createKeyStore(path: string, cipher: Cipher): KeyStore {
  let known: string | null = null

  const remove = (): void => {
    rmSync(path, { force: true })
    known = null
  }

  return {
    status: () => {
      if (existsSync(path)) return 'saved'
      return known === null ? 'none' : 'session'
    },
    read: () => (known ??= cipher.decrypt(readFileSync(path))),
    save: (key) => {
      if (cipher.available()) {
        writeFileSync(path, cipher.encrypt(key), { mode: 0o600 })
      } else {
        // An older one on the disk would come back the next time
        remove()
      }
      known = key
    },
    remove
  }
}
