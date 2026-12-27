import { useState } from 'react'
import type { Theme } from '../../../../shared/types'

type Palette = { bg: string; surface: string; title: string; text: string }

// Fixed colors: each preview shows its theme, not the one in use
const dark: Palette = { bg: '#00141a', surface: '#001b22', title: '#dfe6e6', text: '#586e74' }
const light: Palette = { bg: '#fdf6e3', surface: '#eee8d5', title: '#073642', text: '#93a1a1' }

const options: { id: Theme; label: string; previews: Palette[] }[] = [
  { id: 'system', label: 'Automático', previews: [dark, light] },
  { id: 'light', label: 'Claro', previews: [light] },
  { id: 'dark', label: 'Oscuro', previews: [dark] }
]

function Preview({ bg, surface, title, text }: Palette): React.JSX.Element {
  return (
    <span className="flex flex-1" style={{ background: bg }}>
      <span className="w-[34%]" style={{ background: surface }} />
      <span className="flex flex-1 flex-col gap-1.75 px-2.5 py-3.5">
        <span className="h-1.5 w-[70%] rounded-full" style={{ background: title }} />
        <span className="h-1 rounded-full" style={{ background: text }} />
        <span className="h-1 w-4/5 rounded-full" style={{ background: text }} />
      </span>
    </span>
  )
}

type Props = { theme: Theme; onChange: (theme: Theme) => Promise<boolean> }

export default function ThemeSection({ theme, onChange }: Props): React.JSX.Element {
  const [failed, setFailed] = useState(false)

  const choose = async (id: Theme): Promise<void> => {
    setFailed(false)
    setFailed(!(await onChange(id)))
  }

  return (
    <section aria-labelledby="settings-theme" className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1">
        <h3 id="settings-theme" className="text-base font-semibold text-strong">
          Tema
        </h3>
        <p className="text-13 text-muted">
          Automático sigue el modo claro u oscuro de tu computadora.
        </p>
      </div>
      <div role="radiogroup" aria-labelledby="settings-theme" className="grid grid-cols-3 gap-3.5">
        {options.map(({ id, label, previews }) => (
          <label
            key={id}
            className="flex cursor-pointer flex-col overflow-hidden rounded-xl border-2 border-border
              bg-surface has-checked:border-agent-400 has-focus-visible:outline-2
              has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
          >
            <span aria-hidden="true" className="flex h-23">
              {previews.map((palette) => (
                <Preview key={palette.bg} {...palette} />
              ))}
            </span>
            <span className="flex items-center gap-2 px-3 py-2.5 text-sm font-medium text-strong">
              <input
                type="radio"
                name="theme"
                checked={theme === id}
                onChange={() => choose(id)}
                className="size-4 accent-agent-400 outline-none"
              />
              {label}
            </span>
          </label>
        ))}
      </div>
      {failed && (
        <p role="alert" className="text-13 text-red">
          No se pudo guardar el tema.
        </p>
      )}
    </section>
  )
}
