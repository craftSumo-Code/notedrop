import { WRITER } from '../../shared/writer'

/** What an agent gets to resolve a request. */
export type AgentJob = {
  /** Null for General, which isn't a stored agent. */
  agentId: string | null
  agentName: string
  prompt: string
  text: string
  instructions: string
}

/** A failure explained for whoever asked: its message is shown next to the request. */
export class AgentError extends Error {}

/** What resolves the requests: Claude or, without an API key, a simulation without AI. */
export type AgentEngine = {
  /** How long the agent is expected to take, in milliseconds. */
  durationOf: (agentName: string) => number
  /** `signal` tells when the answer is no longer wanted. */
  propose: (job: AgentJob, signal: AbortSignal) => Promise<string>
}

type Skill = { delay: number; propose: (text: string) => string }

const SUMMARY_WORDS = 12

/** A sentence ends with ".", "!" or "?" before a space or the end, or with a line break. */
function sentencesOf(text: string): string[] {
  return text
    .split('\n')
    .flatMap((line) => line.split(/(?<=[.!?])\s+/))
    .map((sentence) => sentence.trim())
    .filter(Boolean)
}

function summarize(text: string): string {
  const [first = ''] = sentencesOf(text)
  const words = first.split(/\s+/)
  return words.length > SUMMARY_WORDS ? words.slice(0, SUMMARY_WORDS).join(' ') : first
}

function correct(text: string): string {
  return text.replace(
    /(?<![\p{L}\p{M}\p{N}_])(?:[Tt]endrian|[Qq])(?![\p{L}\p{M}\p{N}_])/gu,
    (word) => {
      if (word === 'q') return 'que'
      if (word === 'Q') return 'Que'
      return `${word[0]}endrían`
    }
  )
}

function suggest(text: string): string {
  return [text, '1. Versión más corta', '2. Versión más formal', '3. Versión con un ejemplo'].join(
    '\n'
  )
}

function organize(text: string): string {
  return sentencesOf(text)
    .map((sentence) => `- [ ] ${sentence}`)
    .join('\n')
}

function write(text: string): string {
  return `${text}\n\nEste es un texto de prueba. Para que lo escriba la IA, cargá tu clave de API de Claude en Configuración.`
}

const skills = new Map<string, Skill>([
  ['Resumidor', { delay: 8_000, propose: summarize }],
  ['Corrector', { delay: 5_000, propose: correct }],
  ['Ideas', { delay: 12_000, propose: suggest }],
  ['Organizador', { delay: 15_000, propose: organize }],
  [WRITER, { delay: 6_000, propose: write }]
])

// General and any agent with another name
const otherSkill: Skill = { delay: 10_000, propose: (text) => `${text} (simulado)` }

function skillOf(agentName: string): Skill {
  return skills.get(agentName) ?? otherSkill
}

/** What multiplies the delays; anything but a number from 0 up leaves them as they are. */
export function delayFactor(value: string | undefined): number {
  const factor = value?.trim() ? Number(value) : 1
  return Number.isFinite(factor) && factor >= 0 ? factor : 1
}

export function createSimulator(factor = 1): AgentEngine {
  return {
    durationOf: (agentName) => Math.round(skillOf(agentName).delay * factor),
    propose: async ({ agentName, text }) => skillOf(agentName).propose(text)
  }
}
