export type Note = {
  id: string
  title: string
  body: string
  notebook: string
  updatedAt: string
}

export const notes: Note[] = [
  {
    id: '1',
    title: 'Setup de Electron con Vite',
    body: 'Pasos para crear el proyecto con electron-vite, React y TypeScript, y levantarlo en modo desarrollo.',
    notebook: 'Proyectos',
    updatedAt: 'hace 5 min'
  },
  {
    id: '2',
    title: 'Ideas para la búsqueda',
    body: 'Indexar títulos y contenido, filtros por etiqueta y notebook, resaltar coincidencias.',
    notebook: 'Ideas',
    updatedAt: 'hace 2 h'
  },
  {
    id: '3',
    title: 'Checklist de deploy',
    body: 'Revisar variables de entorno, correr migraciones, limpiar caché y verificar logs.',
    notebook: 'Trabajo',
    updatedAt: 'ayer'
  },
  {
    id: '4',
    title: 'Lecturas pendientes',
    body: 'Artículos sobre sincronización offline-first, CRDT y PouchDB con CouchDB.',
    notebook: 'Personal',
    updatedAt: '28 nov'
  }
]
