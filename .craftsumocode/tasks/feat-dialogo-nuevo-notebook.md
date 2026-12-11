# Feature: diálogo para crear notebooks

Rama: `feat/dialogo-nuevo-notebook` · Fecha: 2026-12-10 · PR: https://github.com/craftSumo-Code/notedrop/pull/5 (apilado sobre #4)

## Pedido
Cambiar la forma de crear un notebook: en vez del input inline de la barra lateral, un diálogo "Nuevo notebook" con el nombre, "Empezar desde" y los botones Cancelar/Crear. Las plantillas se mostraron como referencia, pero por ahora no se aplican.

## Solución
- `<dialog>` nativo con `showModal()` (el foco, el Escape y el fondo vienen del navegador), en lugar de un overlay propio.
- `NewNotebookDialog.tsx` (nuevo): nombre, "Empezar desde" con una sola opción ("Notebook vacío"), Cancelar/Crear. Crear queda deshabilitado si el nombre está vacío. Si falla, muestra el error y queda abierto.
- `Sidebar.tsx`: el "+" de NOTEBOOKS y el "Crear notebook en X" abren el diálogo (con título "Nuevo notebook en X"). Las etiquetas siguen con el input inline.

## Impacto
- Dato clave (nivel 4): los e2e existentes usan el textbox "Nombre del notebook" y Enter. El diálogo los mantiene y los e2e pasan sin cambios.
- Riesgo cubierto: antes, un nombre repetido fallaba en silencio. Ahora se muestra "No se pudo crear el notebook.".

## Capturas
| Antes | Después |
|---|---|
| ![](img/feat-dialogo-nuevo-notebook/before-01-nuevo-notebook.png) | ![](img/feat-dialogo-nuevo-notebook/after-01-nuevo-notebook.png) |

Notebook en la raíz: el input inline pasa a ser el diálogo modal.

| Antes | Después |
|---|---|
| ![](img/feat-dialogo-nuevo-notebook/before-02-notebook-hijo.png) | ![](img/feat-dialogo-nuevo-notebook/after-02-notebook-hijo.png) |

Notebook hijo de Trabajo: el título del diálogo dice "Nuevo notebook en Trabajo".

## Verificación
- `pnpm test:e2e`: 10 OK, incluido el nuevo `notebook-dialog.spec.ts` (antes fallaba porque no había diálogo).
- `pnpm test`: 64 OK.
- `typecheck`, `eslint` y `prettier` limpios.

## Pendiente
- Plantillas (Knowledge base, Product development…): fuera de alcance.
- Hay que mergear #4 antes, o este PR pasa a apuntar a master cuando se mergee #4.
