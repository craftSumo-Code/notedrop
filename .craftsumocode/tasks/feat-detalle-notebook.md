# Feature: detalle de notebook e íconos de la barra lateral

Rama: `feat/detalle-notebook` · Fecha: 2026-12-10 · PR: https://github.com/craftSumo-Code/notedrop/pull/6 (apilado sobre #5 → #4)

## Pedido
Alinear los íconos de la barra lateral con la referencia y agregar el botón "Detalle", que entra al notebook. Dentro del notebook se ven sus notas y sus hijos, y desde ahí se crean los sub-notebooks.

## Solución
- Íconos: `FileTextIcon` (todas las notas), `BookIcon` (notebooks, también en el diálogo y el editor), `PlusCircleIcon` (agregar en sección).
- `NotebookNode`: el "+" por fila pasa a ser "Detalle ›" (`Entrar a X`), visible al pasar el mouse en lugar del contador.
- `Sidebar`: el estado `root` local cambia lo que se lista. En el detalle se ven las migas (volver a la raíz y los ancestros), "Todas las notas" del notebook, NOTEBOOKS con los hijos (el "+" crea en ese notebook) y las etiquetas. Entrar también selecciona el notebook.
- Archivos: `Sidebar.tsx`, `NewNotebookDialog.tsx`, `Editor.tsx` y los e2e `notebook-detail` (nuevo), `notebook-tree` y `notebook-dialog`.

## Impacto
- Dato clave (nivel 4): entrar selecciona el notebook y la lista usa `notesIn` del subárbol. Lo cubre el e2e.
- Desaparece `Crear notebook en X`: los dos e2e que lo usaban pasaron al flujo de detalle.
- Al volver a la raíz, la selección sigue en el notebook.

## Capturas
| Antes | Después |
|---|---|
| ![](img/feat-detalle-notebook/before-01-sidebar-hover.png) | ![](img/feat-detalle-notebook/after-01-sidebar-hover.png) |

Mouse sobre Trabajo: antes mostraba un "+" chico y ahora "Detalle ›" en lugar del contador. Los íconos son los nuevos.

| Antes | Después |
|---|---|
| ![](img/feat-detalle-notebook/before-02-detalle-trabajo.png) | ![](img/feat-detalle-notebook/after-02-detalle-trabajo.png) |

Dentro de Trabajo, con Clientes recién creado. En el antes no existía el detalle (es la misma pantalla de la raíz).

## Verificación
- `pnpm test:e2e`: 11 OK, incluido `notebook-detail.spec.ts` (antes fallaba).
- `pnpm test`: 64 OK.
- `typecheck`, `eslint` y `prettier` limpios.

## Pendiente
- Orden de merge: #4 → #5 → #6.
- Fuera de alcance: la búsqueda en la sección, los estados (Active, On Hold…) y las etiquetas filtradas por notebook.
- Reiniciar `pnpm dev` si estaba corriendo.
