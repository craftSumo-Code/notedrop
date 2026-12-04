import Markdown from 'react-markdown'

type LinkProps = {
  href?: string
  children?: React.ReactNode
}

function Link({ href, children }: LinkProps): React.JSX.Element {
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

const components = { a: Link }

type Props = {
  body: string
}

export default function Preview({ body }: Props): React.JSX.Element {
  return (
    <div role="region" aria-label="Vista previa" className="markdown min-w-0">
      <Markdown components={components}>{body}</Markdown>
    </div>
  )
}
