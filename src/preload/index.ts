import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { Api } from '../shared/types'

const api: Api = {
  notes: {
    list: () => ipcRenderer.invoke('notes:list'),
    create: (notebookId) => ipcRenderer.invoke('notes:create', notebookId),
    update: (id, changes) => ipcRenderer.invoke('notes:update', id, changes),
    updateSync: (id, changes) => ipcRenderer.sendSync('notes:updateSync', id, changes),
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
  trash: {
    list: () => ipcRenderer.invoke('trash:list'),
    empty: () => ipcRenderer.invoke('trash:empty')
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
