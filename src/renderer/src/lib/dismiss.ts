type Options = {
  /** Whether a press landed on the popover or on what opens it. */
  contains: (target: EventTarget | null) => boolean
  onEscape: () => void
  onOutside: () => void
}

/** Closes a popover with Escape or with a press outside it; returns how to stop listening. */
export function watchDismiss(
  source: EventTarget,
  { contains, onEscape, onOutside }: Options
): () => void {
  const onPointerDown = (e: Event): void => {
    if (!contains(e.target)) onOutside()
  }
  const onKeyDown = (e: Event): void => {
    if ((e as KeyboardEvent).key !== 'Escape') return
    e.preventDefault()
    onEscape()
  }
  source.addEventListener('pointerdown', onPointerDown)
  source.addEventListener('keydown', onKeyDown)
  return () => {
    source.removeEventListener('pointerdown', onPointerDown)
    source.removeEventListener('keydown', onKeyDown)
  }
}
