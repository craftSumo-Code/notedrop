# noteDrop

Aplicación de escritorio para tomar notas en Markdown. Las notas se guardan en tu computadora, en una base SQLite, y no hace falta crear una cuenta.

> Está en desarrollo y todavía no hay instaladores publicados. Para probarla, seguí los pasos de [Desarrollo](#desarrollo).

## Qué hace

- **Editor Markdown** con vista previa, vista dividida, listas que se continúan solas y un menú `/` para insertar títulos, tareas, tablas, enlaces y más.
- **Notebooks anidados**, que se pueden crear desde una plantilla, mover, renombrar y borrar.
- **Etiquetas, favoritas y estados** (activa, en espera, completada, descartada) para clasificar las notas.
- **Búsqueda** por título y contenido, y orden configurable de la lista.
- **Progreso de tareas** visible en la lista de notas.
- **Papelera**, con opción de restaurar.
- **Exportar** una nota como archivo `.md`.

### Atajos

En macOS usá `⌘` en lugar de `Ctrl`.

| Atajo              | Acción                       |
| ------------------ | ---------------------------- |
| `Ctrl+N`           | Nueva nota                   |
| `Ctrl+/`           | Mostrar u ocultar el sidebar |
| `Ctrl+Shift+F`     | Expandir el editor           |
| `Ctrl+[`, `Ctrl+]` | Ir atrás o adelante          |
| `Esc`              | Salir del editor expandido   |
| `/`                | Abrir el menú de bloques     |

## Dónde están las notas

En el archivo `notedrop.db`, dentro de la carpeta de datos de la app:

| Sistema | Carpeta                                   |
| ------- | ----------------------------------------- |
| macOS   | `~/Library/Application Support/note-app/` |
| Windows | `%APPDATA%\note-app\`                     |
| Linux   | `~/.config/note-app/`                     |

La carpeta conserva el nombre anterior de la app, `note-app`, para no perder las notas ya creadas. Para hacer una copia de seguridad, cerrá la app y copiá el archivo.

Para usar otra base, por ejemplo mientras desarrollás, indicá su ruta en la variable `NOTEDROP_DB`.

## Desarrollo

Necesitás [Node.js](https://nodejs.org/) 22.12 o posterior y [pnpm](https://pnpm.io/) 10.

```bash
pnpm install
pnpm dev
```

| Comando          | Qué hace                                    |
| ---------------- | ------------------------------------------- |
| `pnpm dev`       | Abre la app y recarga los cambios           |
| `pnpm lint`      | Revisa el código con ESLint                 |
| `pnpm typecheck` | Revisa los tipos de TypeScript              |
| `pnpm test`      | Corre las pruebas unitarias (macOS y Linux) |
| `pnpm test:e2e`  | Compila la app y la prueba con Playwright   |
| `pnpm format`    | Da formato al código con Prettier           |

GitHub Actions corre el lint, los tipos y las dos suites de pruebas en cada pull request y en cada cambio de `master`.

### Estructura

- `src/main`: proceso principal de Electron y base de datos.
- `src/preload`: puente entre el proceso principal y la interfaz.
- `src/renderer`: interfaz en React y Tailwind CSS.
- `src/shared`: tipos y plantillas compartidos.
- `e2e`: pruebas de la app completa.

## Generar instaladores

```bash
pnpm build:mac
pnpm build:win
pnpm build:linux
```

Los archivos quedan en `dist/`. Estos comandos no publican nada. La configuración está en `electron-builder.yml`.

## Licencia

Copyright © 2026 craftSumo-Code. Todos los derechos reservados. Ver [LICENSE](LICENSE).
