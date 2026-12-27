# noteDrop

Aplicación de escritorio para tomar notas en Markdown. Las notas se guardan en tu computadora, en una base SQLite, y no hace falta crear una cuenta.

> Está en desarrollo y todavía no hay instaladores publicados. Para probarla, seguí los pasos de [Desarrollo](#desarrollo).

## Qué hace

- **Editor Markdown** con vista previa, vista dividida, listas que se continúan solas y un menú `/` para insertar títulos, tareas, tablas, enlaces y más.
- **Notebooks anidados**, que se pueden mover, renombrar y borrar.
- **Plantillas** para empezar una nota (reunión, reporte de bug, decisión, plan del día) o un notebook con la estructura ya armada.
- **Inbox**, el notebook que siempre está: ahí van las notas nuevas creadas sin elegir un notebook.
- **Etiquetas, favoritas y estados** (activa, en espera, completada, descartada) para clasificar las notas.
- **Búsqueda** por título y contenido, y orden configurable de la lista.
- **Progreso de tareas** visible en la lista de notas.
- **Agentes**: pedí algo sobre un párrafo, envialo y aceptá o descartá lo que proponen. Responden con Claude si cargás tu clave de API en **Configuración**, con el modelo que elijas para cada uno; el uso se cobra en tu cuenta de Claude Console. Solo se envían el párrafo, tu pedido y las instrucciones del agente. Sin clave, las respuestas son simuladas.
- **Tema claro y oscuro**, según el del sistema o el que elijas en **Configuración**, el engranaje al pie del sidebar.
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

Para usar otra base, por ejemplo mientras desarrollás, indicá su ruta en la variable `NOTEDROP_DB`. Una base nueva empieza sin notas; con `NOTEDROP_SAMPLES=1` se crea con las notas de ejemplo que usan las pruebas.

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

### Desde GitHub

1. En la pestaña [Actions](https://github.com/craftSumo-Code/notedrop/actions/workflows/instaladores.yml), elegí **Instaladores** y presioná **Run workflow**.
2. Cuando termine, abrí la ejecución y descargá el archivo que corresponda desde **Artifacts**. Hace falta haber iniciado sesión en GitHub, y los archivos se borran a los 30 días.

| Archivo                        | Para                                   |
| ------------------------------ | -------------------------------------- |
| `notedrop-…-windows-setup.exe` | Windows de 64 bits                     |
| `notedrop-…-mac-arm64.dmg`     | Mac con chip de Apple (M1 o posterior) |
| `notedrop-…-mac-x64.dmg`       | Mac con procesador Intel               |

Los instaladores no están firmados, así que el sistema avisa la primera vez que se abren:

- **Windows:** en el aviso, elegí **Más información** y después **Ejecutar de todas formas**.
- **macOS:** intentá abrir la app, andá a **Ajustes del Sistema > Privacidad y seguridad** y presioná **Abrir igualmente**.

### En tu computadora

```bash
pnpm build:mac
pnpm build:win
pnpm build:linux
```

Los archivos quedan en `dist/`. Estos comandos no publican nada. La configuración está en `electron-builder.yml`.

## Licencia

Copyright © 2026 craftSumo-Code. Todos los derechos reservados. Ver [LICENSE](LICENSE).
