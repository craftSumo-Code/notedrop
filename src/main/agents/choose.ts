type Candidate = { name: string; instructions: string }

const ROOT_LENGTH = 5
// Shorter words only match themselves: "me" must not match "mejorá"
const MIN_PREFIX_LENGTH = 4
const NAME_POINTS = 2
const INSTRUCTIONS_POINTS = 1

const stopWords = new Set(
  (
    'el la los las un una de del que no y o a en por con para lo le se es ' +
    'esto esta este estos estas eso esa ese esos esas texto parrafo nota sin al su sus mi mis'
  ).split(' ')
)

// Lowercase and without accents; the tilde of the ñ (U+0303 after an n) stays
function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/(?!(?<=n)\u0303)\p{M}/gu, '')
    .normalize('NFC')
}

function wordsOf(text: string): string[] {
  const words = normalize(text).split(/[^\p{L}\p{N}]+/u)
  return [...new Set(words.filter((word) => word && !stopWords.has(word)))]
}

function sameRoot(a: string, b: string): boolean {
  const shortest = Math.min(a.length, b.length)
  if (shortest < MIN_PREFIX_LENGTH) {
    return a === b
  }

  const length = Math.min(shortest, ROOT_LENGTH)
  return a.slice(0, length) === b.slice(0, length)
}

function score(words: string[], agent: Candidate): number {
  const name = wordsOf(agent.name)
  const instructions = wordsOf(agent.instructions)
  let points = 0
  for (const word of words) {
    if (name.some((other) => sameRoot(word, other))) {
      points += NAME_POINTS
    }
    if (instructions.some((other) => sameRoot(word, other))) {
      points += INSTRUCTIONS_POINTS
    }
  }

  return points
}

/**
 * Returns the agent whose name and instructions best match the prompt, or null if none does.
 * On a tie the first one in the list wins.
 */
export function chooseAgent<T extends Candidate>(prompt: string, agents: readonly T[]): T | null {
  const words = wordsOf(prompt)
  let chosen: T | null = null
  let best = 0
  for (const agent of agents) {
    const points = score(words, agent)
    if (points > best) {
      chosen = agent
      best = points
    }
  }

  return chosen
}
