import { useEffect, useState } from 'react'
import RequestBox from './RequestBox'

type Props = {
  initialIdea: string
  /** Rejects when the request could not be saved. */
  onSubmit: (idea: string) => Promise<void>
  onCancel: () => void
  onRender: () => void
}

/** Asks what text to write. Unlike the requests about a paragraph, it is sent right away. */
export default function WriteBox({ initialIdea, ...box }: Props): React.JSX.Element {
  const [simulated, setSimulated] = useState(false)

  useEffect(() => {
    window.api.settings.get().then(
      ({ apiKey }) => setSimulated(apiKey === 'none'),
      () => {
        // Only the hint depends on it
      }
    )
  }, [])

  return (
    <RequestBox
      {...box}
      initialPrompt={initialIdea}
      label="¿Qué querés que escriba?"
      placeholder="Por ejemplo: un cuento sobre un ratón marinero"
      submitLabel="Escribir"
      failure="No se pudo pedir el texto. Si hay un bloque de código sin cerrar, cerralo y probá de nuevo."
      hint={
        simulated
          ? 'Falta la clave de API en Configuración: va a ser un texto de prueba.'
          : 'Se envía a Claude. Después aceptás o descartás el texto.'
      }
    />
  )
}
