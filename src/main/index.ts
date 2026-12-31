import {
  app,
  shell,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  nativeTheme,
  net,
  safeStorage
} from 'electron'
import { writeFile } from 'fs/promises'
import { userInfo } from 'os'
import { dirname, join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { createKeyStore } from './agents/apiKey'
import type { Cipher } from './agents/apiKey'
import { checkKey, createClaudeEngine } from './agents/claude'
import { createRunner } from './agents/runner'
import { AgentError, createSimulator, delayFactor } from './agents/simulator'
import type { AgentEngine } from './agents/simulator'
import { openDatabase } from './db'
import { listAgents } from './db/agents'
import {
  createNote,
  createNoteFromTemplate,
  emptyTrash,
  listNotes,
  listTrash,
  moveNote,
  restoreNote,
  setFavorite,
  setStatus,
  trashNote,
  updateNote
} from './db/notes'
import {
  createNotebook,
  createNotebookFromTemplate,
  deleteNotebook,
  listNotebooks,
  moveNotebook,
  renameNotebook
} from './db/notebooks'
import { getModels, getTheme, isTheme, saveModel, saveTheme } from './db/settings'
import { createTag, deleteTag, listTags, renameTag, tagNote, untagNote } from './db/tags'
import {
  acceptRequest,
  createRequest,
  discardRequest,
  listRequests,
  removeRequest,
  saveRequests,
  updateRequest
} from './db/requests'
import { createMacSource, createUpdates, createWindowsSource } from './updates'
import type { Updater, UpdateSource } from './updates'
import { isModel } from '../shared/models'
import type {
  NoteChanges,
  NoteStatus,
  RequestChanges,
  SaveKeyResult,
  UnsavedRequests
} from '../shared/types'

// Tests pass their own database; keep their window state (localStorage) next to it
if (process.env['NOTEDROP_DB']) {
  app.setPath('userData', join(dirname(process.env['NOTEDROP_DB']), 'user-data'))
} else {
  // The app used to be called note-app: keep that folder so existing notes stay where they are
  app.setPath('userData', join(app.getPath('appData'), 'note-app'))
}

function stringArg(value: unknown, name: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Argumento no válido: ${name}`)
  }
  return value
}

function numberArg(value: unknown, name: string): number {
  if (typeof value !== 'number') {
    throw new Error(`Argumento no válido: ${name}`)
  }
  return value
}

function requestChanges(value: unknown): string | RequestChanges {
  if (typeof value === 'string') {
    return value
  }
  if (typeof value !== 'object' || value === null) {
    throw new Error('Argumento no válido: pedido')
  }
  const { prompt, line, original } = value as Record<string, unknown>
  return {
    prompt: prompt === undefined ? undefined : stringArg(prompt, 'pedido'),
    line: line === undefined ? undefined : numberArg(line, 'línea'),
    original: original === undefined ? undefined : stringArg(original, 'párrafo')
  }
}

function stringsArg(value: unknown, name: string): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`Argumento no válido: ${name}`)
  }
  return value.map((item) => stringArg(item, name))
}

// The keychain of macOS, DPAPI on Windows or the password manager of Linux. Without one, Linux
// would "encrypt" with a password anybody can know
const systemCipher: Cipher = {
  available: () =>
    safeStorage.isEncryptionAvailable() &&
    (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text'),
  encrypt: (text) => safeStorage.encryptString(text),
  decrypt: (data) => safeStorage.decryptString(data)
}

function userName(): string {
  try {
    return userInfo().username
  } catch {
    // Some systems have no user entry for the process
    return 'Usuario'
  }
}

/** Only installed apps update themselves; there are no published versions for Linux. */
function updateSource(): UpdateSource | null {
  if (!app.isPackaged) return null
  if (process.platform === 'win32') {
    let updater: Updater | undefined
    // Its `autoUpdater` is missing when loaded with import(): it is a getter Node can't detect
    return createWindowsSource(
      async () => (updater ??= new (await import('electron-updater')).NsisUpdater())
    )
  }
  if (process.platform === 'darwin') {
    // The Intel app also runs on Apple chips, where the other installer is the right one
    const arch = app.runningUnderARM64Translation ? 'arm64' : process.arch
    return createMacSource((url, init) => net.fetch(url, init), app.getVersion(), arch)
  }
  return null
}

// Same as --color-bg in each theme: the window paints it before the page does
function windowBackground(): string {
  return nativeTheme.shouldUseDarkColors ? '#00141a' : '#fdf6e3'
}

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1280,
    minWidth: 1000,
    height: 800,
    show: false,
    backgroundColor: windowBackground(),
    autoHideMenuBar: true,
    ...(process.platform === 'darwin'
      ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 14, y: 12 } }
      : {}),
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  // The page only blocks the close when it couldn't save the last changes
  mainWindow.webContents.on('will-prevent-unload', (event) => {
    const choice = dialog.showMessageBoxSync(mainWindow, {
      type: 'warning',
      buttons: ['Volver a la nota', 'Cerrar sin guardar'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
      message: 'No se pudieron guardar los últimos cambios',
      detail: 'Si cerrás ahora, se perderá lo último que escribiste.'
    })
    if (choice === 1) {
      event.preventDefault()
    }
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.craftSumoCode.notedrop')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  const dbPath = process.env['NOTEDROP_DB'] || join(app.getPath('userData'), 'notedrop.db')
  const db = openDatabase(dbPath, Date.now(), process.env['NOTEDROP_SAMPLES'] === '1')
  nativeTheme.themeSource = getTheme(db)
  const simulator = createSimulator(delayFactor(process.env['NOTEDROP_AGENT_DELAY_FACTOR']))
  const apiKey = createKeyStore(join(app.getPath('userData'), 'claude-api-key'), systemCipher)
  const pickEngine = (): AgentEngine => {
    if (apiKey.status() === 'none') return simulator
    try {
      return createClaudeEngine(apiKey.read(), getModels(db))
    } catch (error) {
      console.error('No se pudo leer la clave de API', error)
      return {
        durationOf: () => 0,
        propose: async () => {
          throw new AgentError(
            'No se pudo leer la clave de API guardada. Volvé a cargarla en Configuración.'
          )
        }
      }
    }
  }
  const runner = createRunner(db, pickEngine, (requests) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send('requests:changed', requests)
    }
  })
  ipcMain.handle('notes:list', () => listNotes(db))
  ipcMain.handle('clipboard:writeText', (_event, text: string) => clipboard.writeText(text))
  ipcMain.handle('notes:exportMarkdown', async (event, title: string, body: string) => {
    const name = (title.trim() || 'Sin título').replace(/[\\/:*?"<>|]/g, '-')
    const window = BrowserWindow.fromWebContents(event.sender)
    const options = {
      defaultPath: join(app.getPath('documents'), `${name}.md`),
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    }
    const result = window
      ? await dialog.showSaveDialog(window, options)
      : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) {
      return false
    }
    await writeFile(result.filePath, body, 'utf8')
    return true
  })
  ipcMain.handle('notes:create', (_event, notebookId?: string) =>
    createNote(db, Date.now(), notebookId)
  )
  ipcMain.handle('notes:createFromTemplate', (_event, templateId: string) =>
    createNoteFromTemplate(db, templateId)
  )
  ipcMain.handle('notes:update', (_event, id: string, changes: NoteChanges) =>
    updateNote(db, id, changes)
  )
  ipcMain.on(
    'notes:updateSync',
    (event, id: string, changes: NoteChanges, requests: UnsavedRequests) => {
      try {
        updateNote(db, id, changes)
        event.returnValue = true
      } catch {
        event.returnValue = false
        return
      }
      saveRequests(db, requests)
    }
  )
  ipcMain.handle('notes:move', (_event, id: string, notebookId: string) =>
    moveNote(db, id, notebookId)
  )
  ipcMain.handle('notebooks:list', () => listNotebooks(db))
  ipcMain.handle('notebooks:create', (_event, name: string, parentId?: string) =>
    createNotebook(db, name, Date.now(), parentId)
  )
  ipcMain.handle(
    'notebooks:createFromTemplate',
    (_event, name: string, templateId: string, parentId?: string) =>
      createNotebookFromTemplate(db, name, templateId, Date.now(), parentId)
  )
  ipcMain.handle('notebooks:move', (_event, id: string, parentId: string | null) =>
    moveNotebook(db, id, parentId)
  )
  ipcMain.handle('notebooks:rename', (_event, id: string, name: string) =>
    renameNotebook(db, id, name)
  )
  ipcMain.handle('notebooks:delete', (_event, id: string, notesTo?: string) =>
    deleteNotebook(db, id, notesTo)
  )
  ipcMain.handle('notes:tag', (_event, id: string, tagId: string) => tagNote(db, id, tagId))
  ipcMain.handle('notes:untag', (_event, id: string, tagId: string) => untagNote(db, id, tagId))
  ipcMain.handle('tags:list', () => listTags(db))
  ipcMain.handle('tags:create', (_event, name: string) => createTag(db, name))
  ipcMain.handle('tags:rename', (_event, id: string, name: string) => renameTag(db, id, name))
  ipcMain.handle('tags:delete', (_event, id: string) => deleteTag(db, id))
  ipcMain.handle('notes:favorite', (_event, id: string, favorite: boolean) =>
    setFavorite(db, id, favorite)
  )
  ipcMain.handle('notes:status', (_event, id: string, status: NoteStatus) =>
    setStatus(db, id, status)
  )
  ipcMain.handle('notes:trash', (_event, id: string) => trashNote(db, id))
  ipcMain.handle('notes:restore', (_event, id: string) => restoreNote(db, id))
  ipcMain.handle('settings:get', () => ({
    theme: getTheme(db),
    userName: userName(),
    apiKey: apiKey.status(),
    models: getModels(db),
    version: app.getVersion()
  }))
  ipcMain.handle('settings:saveApiKey', async (_event, value: unknown): Promise<SaveKeyResult> => {
    const key = stringArg(value, 'clave').trim()
    const problem = await checkKey(key)
    if (problem) {
      return { ok: false, reason: problem }
    }
    apiKey.save(key)
    return { ok: true, apiKey: apiKey.status() }
  })
  ipcMain.handle('settings:removeApiKey', () => apiKey.remove())
  ipcMain.handle('settings:setModel', (_event, agentIds: unknown, model: unknown) => {
    if (!isModel(model)) {
      throw new Error('Argumento no válido: modelo')
    }
    return saveModel(db, stringsArg(agentIds, 'agentes'), model)
  })
  ipcMain.handle('settings:setTheme', (_event, theme: unknown) => {
    if (!isTheme(theme)) {
      throw new Error('Argumento no válido: tema')
    }
    saveTheme(db, theme)
    nativeTheme.themeSource = theme
  })
  const updates = createUpdates(updateSource(), shell.openExternal, (update) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send('updates:changed', update)
    }
  })
  ipcMain.handle('updates:get', () => updates.current())
  ipcMain.handle('updates:apply', () => updates.apply())
  ipcMain.handle('trash:list', () => listTrash(db))
  ipcMain.handle('trash:empty', () => emptyTrash(db))
  ipcMain.handle('agents:list', () => listAgents(db))
  ipcMain.handle('requests:list', () => listRequests(db))
  ipcMain.handle(
    'requests:create',
    (_event, noteId: unknown, line: unknown, original: unknown, prompt: unknown) =>
      createRequest(
        db,
        stringArg(noteId, 'nota'),
        numberArg(line, 'línea'),
        stringArg(original, 'párrafo'),
        stringArg(prompt, 'pedido')
      )
  )
  ipcMain.handle('requests:update', (_event, id: unknown, changes: unknown) =>
    updateRequest(db, stringArg(id, 'id'), requestChanges(changes))
  )
  ipcMain.handle('requests:remove', (_event, id: unknown) => removeRequest(db, stringArg(id, 'id')))
  ipcMain.handle('requests:accept', (_event, id: unknown) => acceptRequest(db, stringArg(id, 'id')))
  ipcMain.handle('requests:discard', (_event, id: unknown) =>
    discardRequest(db, stringArg(id, 'id'))
  )
  ipcMain.handle('requests:sendAll', () => runner.sendAll())
  ipcMain.handle('requests:send', (_event, id: unknown) => runner.send(stringArg(id, 'id')))
  ipcMain.handle('requests:stopAll', () => runner.stopAll())
  app.on('will-quit', () => {
    updates.stop()
    runner.cancelAll()
    db.close()
  })

  nativeTheme.on('updated', () => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.setBackgroundColor(windowBackground())
    }
  })

  createWindow()
  updates.start()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
