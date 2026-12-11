# Feature: árbol de notebooks anidados en la barra lateral

Rama: `feat/notebooks-anidados` · Fecha: 2026-12-09 · PR: https://github.com/craftSumo-Code/notedrop/pull/4

## Pedido
Poder entrar a la lista de todas las notas del notebook elegido, con la barra lateral como árbol: caret-down cuando está abierto y los notebooks hijos adentro. Si un notebook no tiene hijos, solo se ve la fila para entrar y crearle hijos.

## Solución
- Base: `notebooks.parent_id` + migración en `openDatabase` para bases existentes; `createNotebook` acepta `parentId` y valida que exista.
- El árbol se arma en el renderer desde la lista plana (`lib/notebooks.ts`: `childrenOf`, `subtreeIds`, `withSubtreeCounts`).
- `Sidebar`: `NotebookNode` recursivo, con caret-right cerrado y caret-down abierto solo si hay hijos, y botón "Crear notebook en X" al pasar el mouse.
- `App`: el notebook elegido lista sus notas y las de sus descendientes, y el contador suma el subárbol.
- Archivos: `schema.ts`, `db/index.ts`, `db/notebooks.ts`, `shared/types.ts`, `main/index.ts`, `preload/index.ts`, `lib/notebooks.ts`, `Sidebar.tsx`, `App.tsx`, más los tests.

## Impacto
- Dato clave (nivel 4): `ALTER TABLE ... ADD COLUMN parent_id ... REFERENCES` funciona con FK activas y rechaza un padre inexistente.
- Riesgo cubierto: sin la migración, la base real se rompía al leer `parent_id`.
- El nombre sigue siendo único global: no puede haber dos notebooks con el mismo nombre, aunque tengan padres distintos.

## Capturas
| Antes | Después |
|---|---|
| ![](img/feat-notebooks-anidados/before-01-notebook-trabajo.png) | ![](img/feat-notebooks-anidados/after-01-notebook-trabajo.png) |

Trabajo abierto (caret-down) con Clientes y Reuniones. Lista 2 notas: la propia y la de Clientes.

| Antes | Después |
|---|---|
| ![](img/feat-notebooks-anidados/before-02-notebook-cerrado.png) | ![](img/feat-notebooks-anidados/after-02-notebook-cerrado.png) |

Trabajo cerrado (caret-right) y los hijos ocultos. Los notebooks sin hijos se ven sin caret. En el antes no había árbol.

## Verificación
- `pnpm test`: 64 OK.
- `pnpm test:e2e`: 9 OK, incluido `notebook-tree.spec.ts`.
- `typecheck`, `eslint` y `prettier` limpios.

## Pendiente
- La base real se migra sola al abrir la app (no hace falta un paso aparte). Hay que reiniciar `pnpm dev` si estaba corriendo.
- Fuera de alcance: mover notebooks de padre, borrar notebooks y recordar qué nodos estaban abiertos.
