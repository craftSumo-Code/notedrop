export type SlashCommand = {
  id: string
  label: string
  hint: string
  keywords: string[]
  /** Text to insert; `|` marks where the caret goes (first one is removed). */
  snippet: string
}

/** Asks for a text instead of inserting one. */
export const WRITE_COMMAND = 'write'

export const slashCommands: SlashCommand[] = [
  {
    id: WRITE_COMMAND,
    label: 'Redactar con IA',
    hint: 'texto nuevo',
    keywords: ['escribir', 'generar', 'write'],
    snippet: ''
  },
  { id: 'quote', label: 'Cita', hint: '> Cita', keywords: ['blockquote', 'quote'], snippet: '> |' },
  {
    id: 'code',
    label: 'Bloque de código',
    hint: '```',
    keywords: ['codeblock', 'code'],
    snippet: '```|\n\n```'
  },
  { id: 'h1', label: 'Título 1', hint: '#', keywords: ['heading', 'h1'], snippet: '# |' },
  { id: 'h2', label: 'Título 2', hint: '##', keywords: ['heading', 'h2'], snippet: '## |' },
  { id: 'h3', label: 'Título 3', hint: '###', keywords: ['heading', 'h3'], snippet: '### |' },
  { id: 'h4', label: 'Título 4', hint: '####', keywords: ['heading', 'h4'], snippet: '#### |' },
  {
    id: 'hr',
    label: 'Línea horizontal',
    hint: '---',
    keywords: ['horizontal rule', 'hr', 'separador'],
    snippet: '---\n|'
  },
  { id: 'ul', label: 'Lista', hint: '-', keywords: ['bullet', 'list'], snippet: '- |' },
  {
    id: 'ol',
    label: 'Lista numerada',
    hint: '1.',
    keywords: ['numbered', 'ordered', 'list'],
    snippet: '1. |'
  },
  {
    id: 'task',
    label: 'Tarea',
    hint: '- [ ]',
    keywords: ['task', 'todo', 'checkbox'],
    snippet: '- [ ] |'
  },
  { id: 'link', label: 'Enlace', hint: '[](url)', keywords: ['link', 'url'], snippet: '[|](url)' },
  {
    id: 'image',
    label: 'Imagen',
    hint: '![alt](url)',
    keywords: ['image', 'img'],
    snippet: '![|](url)'
  },
  {
    id: 'table',
    label: 'Tabla',
    hint: '| a | b |',
    keywords: ['table'],
    snippet: '| | |\n| --- | --- |\n| | |'
  }
]

function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/** Finds an open "/query" right before the caret: "/" at line start or after a space, no spaces in the query. */
export function slashQuery(text: string, caret: number): { start: number; query: string } | null {
  const lineStart = text.lastIndexOf('\n', caret - 1) + 1
  const before = text.slice(lineStart, caret)
  const match = /(^|\s)\/([^\s/]*)$/.exec(before)
  if (!match) {
    return null
  }
  const start = lineStart + match.index + match[1].length
  return { start, query: match[2] }
}

export function filterCommands(query: string, commands = slashCommands): SlashCommand[] {
  const needle = fold(query)
  if (!needle) {
    return commands
  }
  const found = commands.filter((c) =>
    [c.label, ...c.keywords].some((k) => fold(k).includes(needle))
  )
  // Unless it is the one being typed, it must not take the Enter from the formats
  const isLast = (c: SlashCommand): boolean =>
    c.id === WRITE_COMMAND && !fold(c.label).startsWith(needle)
  return [...found.filter((c) => !isLast(c)), ...found.filter(isLast)]
}

/** Replaces "/query" (from start to caret) with the command snippet. */
export function applyCommand(
  text: string,
  start: number,
  caret: number,
  command: SlashCommand
): { text: string; caret: number } {
  const marker = command.snippet.indexOf('|')
  const snippet =
    marker === -1
      ? command.snippet
      : command.snippet.slice(0, marker) + command.snippet.slice(marker + 1)
  const offset = marker === -1 ? snippet.length : marker
  return {
    text: text.slice(0, start) + snippet + text.slice(caret),
    caret: start + offset
  }
}
