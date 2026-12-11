# Feature: plantillas al crear un notebook

Rama: `feat/plantillas-notebook` · Fecha: 2026-12-11

## Pedido
En el diálogo "Nuevo notebook", poder empezar desde una plantilla como en Inkdrop. Primera plantilla: Product development (subnotebooks con íconos + etiquetas).

## Solución
- `src/shared/notebookTemplates.ts` (nuevo): definición de plantillas, compartida entre main y renderer. "Desarrollo de producto": raíz con ícono cubo; Features, Bugs, Performance, Experiments, Refactoring, Testing, Chores, Release Notes, Decisions con su ícono; etiquetas Web, Server, Mobile, Docs, Security, Important.
- Íconos: columna `icon` en `notebooks` (nombre del ícono, `NotebookIcon` en `shared/types.ts`). `lib/notebookIcons.ts` lo traduce a Phosphor; sin ícono sigue el libro. Se usa en la barra lateral, el breadcrumb y el diálogo de mover.
- `createNotebookFromTemplate` (main): crea raíz, hijos y etiquetas en una transacción. Las etiquetas existentes se reutilizan (`ensureTag`). IPC `notebooks:createFromTemplate`.
- `NewNotebookDialog`: "Empezar desde" lista Notebook vacío + plantillas (notebooks y etiquetas que crea).

## Impacto
- Dato clave: los nombres eran `UNIQUE` global, así que la plantilla servía una sola vez ("Bugs" ya existía). Ahora son únicos por padre.
- Migración: la tabla `notebooks` se reconstruye (SQLite no permite sacar un UNIQUE de columna) con `foreign_keys` apagado y `foreign_key_check` antes del commit. Índice `UNIQUE (COALESCE(parent_id, ''), name)` para que tampoco se repitan raíces (NULL no choca en un UNIQUE).
- Mover un notebook a un padre donde ya hay uno con su nombre ahora da error claro.

## Verificación
- `vitest`: 107 OK (8 nuevos: plantilla, reutilizar etiquetas, dos productos, transacción, unicidad por padre, mover con nombre repetido, migración).
- `typecheck`, `eslint` y `prettier` limpios.
- e2e nuevo: `e2e/notebook-template.spec.ts` (falta correrlo en la Mac).

## Pendiente
- Capturas antes/después.
- Colores de etiquetas (Inkdrop las muestra con color).
- Plantilla Knowledge base, si se quiere.
