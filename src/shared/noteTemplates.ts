export type NoteTemplateId = 'meeting' | 'bug-report' | 'decision' | 'day-plan'

export type NoteTemplate = {
  id: NoteTemplateId
  name: string
  description: string
  /** `date` is the day the note is created, already written out: "26 de diciembre". */
  title: (date: string) => string
  body: (date: string) => string
}

export const noteTemplates: NoteTemplate[] = [
  {
    id: 'meeting',
    name: 'Reunión',
    description: 'Anotá lo que se habló, lo que se decidió y lo que quedó por hacer.',
    title: (date) => `Reunión del ${date}`,
    body: (date) => `- **Fecha:** ${date}
- **Participantes:** 

## Temas

- 

## Decisiones

- 

## Tareas

- [ ] 
`
  },
  {
    id: 'bug-report',
    name: 'Reporte de bug',
    description: 'Describí un error con lo necesario para reproducirlo y corregirlo.',
    title: () => 'Reporte de bug',
    body: (date) => `- **Fecha:** ${date}
- **Versión:** 
- **Sistema:** 

## Pasos para reproducirlo

1. 

## Resultado esperado



## Resultado obtenido



## Notas

`
  },
  {
    id: 'decision',
    name: 'Decisión',
    description: 'Dejá registrado qué se eligió, entre qué opciones y por qué.',
    title: () => 'Decisión',
    body: (date) => `**Fecha:** ${date}

## Contexto



## Opciones

- 

## Decisión



## Consecuencias

- 
`
  },
  {
    id: 'day-plan',
    name: 'Plan del día',
    description: 'Elegí lo importante de hoy y separá lo que puede esperar.',
    title: (date) => `Plan del ${date}`,
    body: () => `## Lo importante

- [ ] 

## Si queda tiempo

- [ ] 

## Notas

`
  }
]

export function findNoteTemplate(id: string): NoteTemplate | undefined {
  return noteTemplates.find((t) => t.id === id)
}

/** Headings of the note, to show what it brings before using it. */
export function templateSections(template: NoteTemplate): string[] {
  return [...template.body('').matchAll(/^## (.+)$/gm)].map((match) => match[1])
}
