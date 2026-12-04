const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export function formatDate(timestamp: number, now = Date.now()): string {
  const diff = now - timestamp

  if (diff < MINUTE) {
    return 'ahora'
  }
  if (diff < HOUR) {
    return `hace ${Math.floor(diff / MINUTE)} min`
  }
  if (diff < DAY) {
    return `hace ${Math.floor(diff / HOUR)} h`
  }
  if (diff < 2 * DAY) {
    return 'ayer'
  }
  return new Date(timestamp).toLocaleDateString('es', { day: 'numeric', month: 'short' })
}
