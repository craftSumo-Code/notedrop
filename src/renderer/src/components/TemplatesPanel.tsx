import { useState } from 'react'
import {
  BookIcon,
  BugIcon,
  CopySimpleIcon,
  KanbanIcon,
  ListBulletsIcon,
  SignpostIcon,
  SunIcon,
  TagIcon,
  UsersIcon
} from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import { noteTemplates, templateSections } from '../../../shared/noteTemplates'
import type { NoteTemplateId } from '../../../shared/noteTemplates'
import { notebookTemplates } from '../../../shared/notebookTemplates'
import { templateParts } from '../lib/board'
import { notebookIcon } from '../lib/notebookIcons'
import NewNotebookDialog from './NewNotebookDialog'
import PanelHeader from './PanelHeader'
import type { PanelProps } from './PanelHeader'

const noteIcons: Record<NoteTemplateId, Icon> = {
  meeting: UsersIcon,
  'bug-report': BugIcon,
  decision: SignpostIcon,
  'day-plan': SunIcon
}

type ContentsProps = { icon: Icon; names: string[] }

function Contents({ icon: ContentsIcon, names }: ContentsProps): React.JSX.Element {
  return (
    <span className="flex items-start gap-1.5 text-xs text-muted">
      <ContentsIcon size={12} className="mt-0.5 shrink-0" />
      <span>{names.join(' · ')}</span>
    </span>
  )
}

type CardProps = {
  icon: Icon
  name: string
  description: string
  onUse: () => void
  children: React.ReactNode
}

function Card({
  icon: CardIcon,
  name,
  description,
  onUse,
  children
}: CardProps): React.JSX.Element {
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
      <h4 className="flex items-center gap-2 text-sm font-semibold">
        <CardIcon size={16} className="shrink-0 text-accent-300" />
        {name}
      </h4>
      <p className="text-13 text-muted">{description}</p>
      {children}
      <button
        type="button"
        aria-label={`Usar ${name}`}
        onClick={onUse}
        className="mt-auto h-button self-start rounded-md border border-border px-4 text-13 text-fg
          hover:bg-row-hover active:bg-row-active focus-visible:outline-2 focus-visible:outline-focus"
      >
        Usar
      </button>
    </li>
  )
}

type GroupProps = { id: string; title: string; children: React.ReactNode }

function Group({ id, title, children }: GroupProps): React.JSX.Element {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h3 id={id} className="text-13 font-semibold text-muted">
        {title}
      </h3>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">{children}</ul>
    </section>
  )
}

type Props = PanelProps & {
  /** Both return whether it worked; if so, what was created is already on screen. */
  onCreateNote: (templateId: string) => Promise<boolean>
  onCreateNotebook: (name: string, templateId?: string) => Promise<boolean>
}

export default function TemplatesPanel({
  onCreateNote,
  onCreateNotebook,
  ...panel
}: Props): React.JSX.Element {
  const [creating, setCreating] = useState(false)
  const [failed, setFailed] = useState(false)
  // The notebook template whose name is being asked for
  const [notebookTemplate, setNotebookTemplate] = useState<string | null>(null)

  const createNote = async (templateId: string): Promise<void> => {
    if (creating) {
      return
    }

    setCreating(true)
    setFailed(false)
    const created = await onCreateNote(templateId)
    setCreating(false)
    setFailed(!created)
  }

  return (
    <div className="flex h-full flex-col">
      <PanelHeader
        title="Plantillas"
        icon={CopySimpleIcon}
        iconClass="text-accent-300"
        {...panel}
      />

      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-5">
        {failed && (
          <p role="alert" className="text-13 text-red">
            No se pudo crear la nota.
          </p>
        )}

        <Group id="note-templates" title="Para una nota">
          {noteTemplates.map((template) => (
            <Card
              key={template.id}
              icon={noteIcons[template.id]}
              name={template.name}
              description={template.description}
              onUse={() => createNote(template.id)}
            >
              <Contents icon={ListBulletsIcon} names={templateSections(template)} />
            </Card>
          ))}
        </Group>

        <Group id="notebook-templates" title="Para un notebook">
          {notebookTemplates.map((template) => (
            <Card
              key={template.id}
              icon={notebookIcon(template.icon)}
              name={template.name}
              description={template.description}
              onUse={() => setNotebookTemplate(template.id)}
            >
              <Contents
                icon={template.board ? KanbanIcon : BookIcon}
                names={templateParts(template)}
              />
              <Contents icon={TagIcon} names={template.tags} />
            </Card>
          ))}
        </Group>
      </div>

      {notebookTemplate && (
        <NewNotebookDialog
          templateId={notebookTemplate}
          onCreate={onCreateNotebook}
          onClose={() => setNotebookTemplate(null)}
        />
      )}
    </div>
  )
}
