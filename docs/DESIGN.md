# Diseño: noteDrop

Este archivo dice cómo se ve y cómo habla noteDrop, para decidir cuando una tarea no trae un diseño.
Los valores exactos están en `src/renderer/src/assets/theme.css`. Si no coinciden, manda ese archivo.

## La idea

Una herramienta tranquila para escribir. La nota es lo más visible; todo lo demás se corre.

## Color

Cada color tiene un solo significado.

| Color      | Significa                             | Nombre en el tema |
| ---------- | ------------------------------------- | ----------------- |
| Azul       | Selección, enlaces y acción principal | `accent`, `btn`   |
| Violeta    | Algo de los agentes                   | `agent`           |
| Verde lima | Una propuesta lista para revisar      | `ready`           |
| Rojo       | Borrar, detener o error               | `red`, `danger`   |

- Se usan los colores del tema, nunca un valor suelto en un componente.
- Un color nuevo se agrega en los dos temas, claro y oscuro.
- El violeta no se usa fuera de los agentes: así se reconoce qué es de la IA.
- El color nunca es la única señal: va con un texto, un signo o un ícono.

## Texto y tamaños

- Contraste mínimo de 4,5:1 en los dos temas, para todo lo que haya que leer.
- `strong` para lo importante, `fg` para el texto común, `muted` para lo secundario.
- `faint` no llega a ese contraste: solo para adornos.
- Un error se escribe con `danger-fg`.
- Los tamaños salen del tema. Nada por debajo de 11 px.

## Componentes

- Antes de crear uno, buscar si ya existe: `FormDialog`, `ContextMenu`, `Tooltip`, `iconBtn`.
- Un solo botón principal por pantalla o diálogo.
- Borrar usa el botón rojo con borde, nunca el azul.
- Los íconos son de Phosphor. Un botón con solo un ícono lleva `Tooltip` y `aria-label`.
- El robot de los agentes es solo la cabeza, en líneas finas y sin relleno.

## La IA en pantalla

- Se abre desde el robot. No ocupa lugar si no se usa.
- Una propuesta muestra el texto actual y el nuevo, con **Descartar** y **Aceptar**.
- En la lista de trabajos en curso, lo principal es el agente; el pedido es un detalle.
- Mientras un agente trabaja, se puede seguir escribiendo en el resto de la nota.

## Teclado y movimiento

- Todo se puede hacer con el teclado, y el foco siempre se ve.
- `Esc` cierra lo que está abierto.
- El movimiento avisa que algo está pasando; no decora.
- Si el sistema pide menos movimiento, la animación se detiene.

## Cómo habla

- Español rioplatense, con voseo: "Escribí", "Probá de nuevo".
- Frases cortas, sin signos de exclamación ni palabras técnicas.
- Los botones dicen la acción: **Borrar**, no **Confirmar**.
- Un error dice qué pasó y qué hacer: "No se pudo descartar. Probá de nuevo."
- Antes de borrar, se aclara qué se conserva.

## Cuándo un cambio visual está bien

- Se ve bien en los temas claro y oscuro, y con la ventana en su ancho mínimo (1000 px).
- Se puede usar sin mouse.
- El PR trae capturas de antes y después, en los dos temas.
