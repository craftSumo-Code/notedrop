import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { AgentRequest, Api, Update } from '../shared/types'

const api: Api = {
  notes: {
    list: () => ipcRenderer.invoke('notes:list'),
    create: (notebookId) => ipcRenderer.invoke('notes:create', notebookId),
    createFromTemplate: (templateId) => ipcRenderer.invoke('notes:createFromTemplate', templateId),
    update: (id, changes) => ipcRenderer.invoke('notes:update', id, changes),
    updateSync: (id, changes, requests) =>
      ipcRenderer.sendSync('notes:updateSync', id, changes, requests),
    move: (id, notebookId) => ipcRenderer.invoke('notes:move', id, notebookId),
    tag: (id, tagId) => ipcRenderer.invoke('notes:tag', id, tagId),
    untag: (id, tagId) => ipcRenderer.invoke('notes:untag', id, tagId),
    exportMarkdown: (title, body) => ipcRenderer.invoke('notes:exportMarkdown', title, body),
    favorite: (id, favorite) => ipcRenderer.invoke('notes:favorite', id, favorite),
    status: (id, status) => ipcRenderer.invoke('notes:status', id, status),
    trash: (id) => ipcRenderer.invoke('notes:trash', id),
    restore: (id) => ipcRenderer.invoke('notes:restore', id)
  },
  clipboard: {
    writeText: (text) => ipcRenderer.invoke('clipboard:writeText', text)
  },
  notebooks: {
    list: () => ipcRenderer.invoke('notebooks:list'),
    create: (name, parentId) => ipcRenderer.invoke('notebooks:create', name, parentId),
    createFromTemplate: (name, templateId, parentId) =>
      ipcRenderer.invoke('notebooks:createFromTemplate', name, templateId, parentId),
    move: (id, parentId) => ipcRenderer.invoke('notebooks:move', id, parentId),
    rename: (id, name) => ipcRenderer.invoke('notebooks:rename', id, name),
    delete: (id, notesTo) => ipcRenderer.invoke('notebooks:delete', id, notesTo)
  },
  tags: {
    list: () => ipcRenderer.invoke('tags:list'),
    create: (name) => ipcRenderer.invoke('tags:create', name),
    rename: (id, name) => ipcRenderer.invoke('tags:rename', id, name),
    delete: (id) => ipcRenderer.invoke('tags:delete', id)
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    setTheme: (theme) => ipcRenderer.invoke('settings:setTheme', theme),
    saveApiKey: (key) => ipcRenderer.invoke('settings:saveApiKey', key),
    removeApiKey: () => ipcRenderer.invoke('settings:removeApiKey'),
    setModel: (agentIds, model) => ipcRenderer.invoke('settings:setModel', agentIds, model)
  },
  updates: {
    get: () => ipcRenderer.invoke('updates:get'),
    apply: () => ipcRenderer.invoke('updates:apply'),
    onChanged: (listener) => {
      const handle = (_event: unknown, update: Update): void => listener(update)
      ipcRenderer.on('updates:changed', handle)
      return () => {
        ipcRenderer.removeListener('updates:changed', handle)
      }
    }
  },
  trash: {
    list: () => ipcRenderer.invoke('trash:list'),
    empty: () => ipcRenderer.invoke('trash:empty')
  },
  agents: {
    list: () => ipcRenderer.invoke('agents:list')
  },
  requests: {
    list: () => ipcRenderer.invoke('requests:list'),
    create: (noteId, line, original, prompt) =>
      ipcRenderer.invoke('requests:create', noteId, line, original, prompt),
    update: (id, changes) => ipcRenderer.invoke('requests:update', id, changes),
    remove: (id) => ipcRenderer.invoke('requests:remove', id),
    accept: (id) => ipcRenderer.invoke('requests:accept', id),
    discard: (id) => ipcRenderer.invoke('requests:discard', id),
    sendAll: () => ipcRenderer.invoke('requests:sendAll'),
    send: (id) => ipcRenderer.invoke('requests:send', id),
    stopAll: () => ipcRenderer.invoke('requests:stopAll'),
    onChanged: (listener) => {
      const handle = (_event: unknown, requests: AgentRequest[]): void => listener(requests)
      ipcRenderer.on('requests:changed', handle)
      return () => {
        ipcRenderer.removeListener('requests:changed', handle)
      }
    }
  }
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
