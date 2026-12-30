type MarkdownNode = {
  type: string
  value?: string
  checked?: boolean | null
  children?: MarkdownNode[]
}

const EMPTY_TASK = /^\[([ xX])\]$/

function draw(node: MarkdownNode): void {
  const [paragraph] = node.children ?? []
  if (node.type === 'listItem' && paragraph?.type === 'paragraph') {
    const [text, ...others] = paragraph.children ?? []
    const found = others.length === 0 && text?.type === 'text' && EMPTY_TASK.exec(text.value ?? '')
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
