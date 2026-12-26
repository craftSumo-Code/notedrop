import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

type LinkProps = {
  href?: string
  children?: React.ReactNode
}

function Link({ href, children }: LinkProps): React.JSX.Element {
  // Footnotes jump inside the note
  if (href?.startsWith('#')) return <a href={href}>{children}</a>
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

/** A wide table scrolls on its own instead of stretching the preview. */
function Table({ children }: { children?: React.ReactNode }): React.JSX.Element {
  return (
    <div className="table-scroll">
      <table>{children}</table>
    </div>
  )
}

const components = { a: Link, table: Table }

const footnotes = {
  footnoteLabel: 'Notas al pie',
  footnoteLabelProperties: {},
  footnoteBackLabel: 'Volver al texto'
}

type Props = {
  body: string
}

export default function Preview({ body }: Props): React.JSX.Element {
  return (
    <div role="region" aria-label="Vista previa" className="markdown min-w-0">
      <Markdown remarkPlugins={[remarkGfm]} remarkRehypeOptions={footnotes} components={components}>
        {body}
      </Markdown>
    </div>
  )
}
