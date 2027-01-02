# Producto: noteDrop

Este archivo dice qué es noteDrop y cómo decidir cuando una tarea no lo aclara.
El detalle de las funciones está en el `README.md`.

## Qué es

Una app de escritorio para tomar notas en Markdown, organizadas en notebooks.
Es un proyecto de investigación: sirve para ver hasta dónde llega una app simple.

## Para quién

Para quien ya escribe en Markdown y quiere algo más liviano que Obsidian.
El primer usuario es Daniel: se mejora a partir de lo que surge al usarla.

## Principios

Si dos chocan, gana el que está más arriba.

1. **Las notas no se pierden.** Ningún cambio, actualización o error puede borrar o dañar una nota.
2. **Primero, notebooks y Markdown.** La IA acompaña; nunca ocupa el lugar principal.
3. **La IA propone, el usuario decide.** Nada de lo que escribe un agente entra en la nota sin que lo acepten.
4. **La IA no frena.** Se puede lanzar un pedido sin esperar a que termine otro. Solo se bloquea el párrafo en el que trabaja un agente.
5. **Simple antes que completo.** Si una función necesita explicación, todavía no está lista.

## Qué no hace por ahora

- Plugins o MCP. Antes tiene que existir la versión web.
- Comentar o modificar una propuesta: se acepta o se descarta.

## Por definir

- **Cuenta:** hoy no hace falta crear una. Está planteado un login obligatorio, previo a la sincronización.
- **Dónde viven las notas:** hoy, en una base SQLite local. Se evalúan Cloudflare y repositorios Git del usuario.

Una tarea no puede dar por resuelto nada de esta lista. Si depende de uno de estos puntos, hay que preguntar.

## Cuándo un cambio está bien

- Respeta los principios de arriba.
- Funciona en Windows y en Mac.
- Tiene una prueba que fallaba antes del cambio y pasa después.
- El PR muestra el antes y el después.
