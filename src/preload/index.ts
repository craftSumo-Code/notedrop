import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { AgentRequest, Api } from '../shared/types'

const api: Api = {
  notes: {
    list: () => ipcRenderer.invoke('notes:list'),
    create: (notebookId) => ipcRenderer.invoke('notes:create', notebookId),
    update: (id, changes) => ipcRenderer.invoke('notes:update', id, changes),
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
    move: (id, parentId) => ipcRenderer.invoke('notebooks:move', id, parentId)
  },
  tags: {
    list: () => ipcRenderer.invoke('tags:list'),
    create: (name) => ipcRenderer.invoke('tags:create', name)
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
    sendAll: () => ipcRenderer.invoke('requests:sendAll'),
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
