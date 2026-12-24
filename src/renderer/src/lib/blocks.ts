/** A paragraph: consecutive lines with no blank one in between, or a whole fenced code block. */
export type Block = {
  /** Number of its first line, counting from 1. */
  line: number
  text: string
  lines: string[]
}

const OPENING_FENCE = /^[ \t]*(`{3,}(?=[^`]*$)|~{3,})/
const CLOSING_FENCE = /^[ \t]*(`{3,}|~{3,})[ \t]*$/

function closes(line: string, fence: string): boolean {
  const marker = CLOSING_FENCE.exec(line)?.[1]
  return marker !== undefined && marker[0] === fence[0] && marker.length >= fence.length
}

/** Blank lines inside a fence don't split it, and an unclosed fence runs to the end. */
export function splitBlocks(text: string): Block[] {
  const blocks: Block[] = []
  let lines: string[] = []
  let start = 0
  let fence: string | null = null

  const end = (): void => {
    if (lines.length > 0) {
      blocks.push({ line: start, text: lines.join('\n'), lines })
      lines = []
    }
  }

  text.split('\n').forEach((line, i) => {
    if (fence === null && line.trim() === '') {
      end()
      return
    }
    if (lines.length === 0) {
      start = i + 1
    }
    lines.push(line)
    if (fence === null) {
      fence = OPENING_FENCE.exec(line)?.[1] ?? null
    } else if (closes(line, fence)) {
      fence = null
    }
  })
  end()

  return blocks
}

/** The paragraph that holds a line (from 1); none for the blank lines in between. */
export function blockAt(blocks: Block[], line: number): Block | undefined {
  return blocks.find((block) => line >= block.line && line < block.line + block.lines.length)
}
