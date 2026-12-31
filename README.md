# noteDrop

Aplicación de escritorio para tomar notas en Markdown. Las notas se guardan en tu computadora, en una base SQLite, y no hace falta crear una cuenta.

> Está en desarrollo. Las versiones publicadas están en [Releases](https://github.com/craftSumo-Code/notedrop/releases).

## Qué hace

- **Editor Markdown** con números de línea, vista previa, vista dividida, listas que se continúan solas y un menú `/` para insertar títulos, tareas, tablas, enlaces y más.
- **Notebooks anidados**, que se pueden mover, renombrar y borrar.
- **Tablero** en cada notebook: las notas son tarjetas, repartidas en columnas según su estado, y se arrastran de una a otra.
- **Plantillas** para empezar una nota (reunión, reporte de bug, decisión, plan del día) o un notebook con la estructura ya armada (desarrollo de producto, tareas de un proyecto) y notas de ejemplo.
- **Inbox**, el notebook que siempre está: ahí van las notas nuevas creadas sin elegir un notebook.
- **Etiquetas, favoritas y estados** (activa, en espera, completada, descartada) para clasificar las notas.
- **Búsqueda** por título y contenido, y orden configurable de la lista.
- **Progreso de tareas** visible en la lista de notas.
- **Redactar con IA**: escribí `/`, elegí **Redactar con IA** y contá en una oración qué texto querés. Un agente lo escribe y vos lo aceptás o lo descartás.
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

## Actualizaciones

Al abrirse, y cada 6 horas mientras está abierta, la app instalada busca en Releases si hay una versión nueva:

- **Windows:** la descarga y ofrece **Reiniciar y actualizar**. Si no lo hacés, se instala al cerrar la app.
- **macOS:** avisa y abre la descarga. Hay que cerrar la app y reemplazarla en Aplicaciones, porque macOS solo deja actualizarse solas a las apps firmadas.

Las notas se conservan. La versión instalada se ve en **Configuración**. La primera versión publicada es la 0.1.0. Las copias de prueba con número 1.0.0 son anteriores y no buscan actualizaciones: hay que instalar la 0.1.0 encima, a mano.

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

GitHub Actions corre el lint, los tipos y las dos suites de pruebas en cada pull request y en cada cambio de `master`. Las del robot se corren con `node --test .github/robot/robot.test.mjs`.

### Estructura

- `src/main`: proceso principal de Electron y base de datos.
- `src/preload`: puente entre el proceso principal y la interfaz.
- `src/renderer`: interfaz en React y Tailwind CSS.
- `src/shared`: tipos y plantillas compartidos.
- `e2e`: pruebas de la app completa.

## Cómo entra un cambio a `master`

1. Se abre un pull request y corren las pruebas.
2. Alguien distinto de quien lo escribió lo revisa y, si está bien, le pone la etiqueta `revisado`. Si tiene conflictos, hay que resolverlos antes de etiquetarlo.
3. Con la etiqueta y todas las pruebas en verde, el robot lo une solo. En rojo no lo une.

La revisión vale solo para el commit revisado: si entra otro, el robot quita la etiqueta y hay que revisar de nuevo. Si cambia la rama de destino, además hace falta un commit nuevo, para repetir las pruebas. Para frenar un pull request, sacale la etiqueta o pasalo a borrador.

Se unen a mano los que cambian algo en `.github/` y los que vienen de un fork. El robot no controla quién pone la etiqueta, y GitHub no bloquea `master`: unir a mano un pull request en rojo sigue siendo posible, y no hay que hacerlo.

Las pruebas de cada pull request corren contra el `master` de ese momento. Después de unir, el robot las repite en `master`, por si dos cambios que pasaban por separado no funcionan juntos.

Si uno revisado no entra, el motivo está en el paso «Unir los PR revisados y en verde» de [Robot](https://github.com/craftSumo-Code/notedrop/actions/workflows/robot.yml).

## Publicar una versión

1. Subí `version` en `package.json` (por ejemplo, de `0.1.0` a `0.2.0`) y llevá el cambio a `master`.
2. GitHub corre las pruebas, genera los instaladores, los instala y abre en Windows y Mac, y en Windows comprueba que una versión anterior se actualice sola. Si todo pasa, deja la versión como **borrador** en [Releases](https://github.com/craftSumo-Code/notedrop/releases). Las apps instaladas todavía no la ven.
3. Descargá el instalador del borrador y probalo: que abra, que **Configuración** muestre el número nuevo, que tus notas sigan ahí y que lo nuevo funcione. Hacé antes una [copia de las notas](#dónde-están-las-notas).
4. Editá el borrador, revisá el texto y presioná **Publish release**. A partir de ahí las apps instaladas la ofrecen.

Si encontrás un error en el borrador, corregilo en `master` y corré **Instaladores** a mano: reemplaza los archivos del borrador. Si la versión ya está publicada, corregilo con un número más alto; las apps no vuelven a una versión anterior.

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
