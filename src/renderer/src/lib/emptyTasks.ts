type MarkdownNode = {
  type: string
  value?: string
  checked?: boolean | null
  children?: MarkdownNode[]
  position?: { start: { offset?: number }; end: { offset?: number } }
}

const EMPTY_TASK = /^\[([ xX])\]$/

/** Whether the text is written as it reads, without escaped brackets. */
function isLiteral({ value, position }: MarkdownNode): boolean {
  const { start, end } = position ?? {}
  return (end?.offset ?? 0) - (start?.offset ?? 0) === value?.length
}

function draw(node: MarkdownNode): void {
  const [paragraph] = node.children ?? []
  // With a checkbox already found by GFM, the brackets left are its text
  const isPlain = node.type === 'listItem' && typeof node.checked !== 'boolean'
  if (isPlain && paragraph?.type === 'paragraph') {
    const [text, ...others] = paragraph.children ?? []
    const isAlone = others.length === 0 && text?.type === 'text' && isLiteral(text)
    const found = isAlone && EMPTY_TASK.exec(text.value ?? '')
    if (found) {
      node.checked = found[1] !== ' '
      paragraph.children = []
    }
  }
  node.children?.forEach(draw)
}

/**
 * Remark plugin that draws the checkbox of a task with no text yet, as Enter leaves the next one.
 * GFM would show its brackets.
 */
export function emptyTasks(): (tree: MarkdownNode) => void {
  return draw
}
