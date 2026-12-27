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

export type Proposal = { line: number; original: string; result: string }

/** The text with the proposal in it, where the paragraph was and how many lines it grew. */
export type AppliedProposal = { text: string; line: number; growth: number }

/**
 * Puts a proposal in the place of its paragraph: the one with the text that was sent, the closest
 * to the saved line. Null if that text is no longer in the note.
 */
export function applyProposal(
  text: string,
  { line, original, result }: Proposal
): AppliedProposal | null {
  const [block] = splitBlocks(text)
    .filter((candidate) => candidate.text === original)
    .sort((a, b) => Math.abs(a.line - line) - Math.abs(b.line - line))
  if (!block) return null

  const lines = text.split('\n')
  const proposed = result.split('\n')
  lines.splice(block.line - 1, block.lines.length, ...proposed)
  return {
    text: lines.join('\n'),
    line: block.line,
    growth: proposed.length - block.lines.length
  }
}
