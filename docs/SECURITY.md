# Seguridad: noteDrop

Este archivo dice qué hay que proteger, de quién y qué no se puede cambiar sin preguntar.
Vale para la app de hoy: de escritorio, local y sin cuentas.

## Qué protegemos

Ordenado por importancia.

1. **Las notas.** Que no se pierdan, no se dañen y no salgan de la computadora sin que la persona lo pida.
2. **La clave de API de Claude.** Quien la tenga puede gastar en la cuenta del usuario.
3. **La computadora del usuario.** Una nota no puede abrir ni ejecutar nada por su cuenta.
4. **Las actualizaciones.** Lo que se publica en Releases termina instalado en las máquinas de los usuarios.

## En qué no confiamos

- **El texto de una nota.** Puede ser pegado de una web o de otra persona.
- **Lo que responde la IA.** Se muestra como propuesta, nunca se aplica solo.
- **Los enlaces**, vengan de una nota o de una propuesta.
- **Los PR de un fork.** El repositorio es público.

## De qué no nos ocupamos

- Alguien que ya controla la sesión del usuario en su computadora.
- Las notas no están cifradas en el disco: `notedrop.db` se puede leer con acceso al equipo.

No hace falta sumar defensas para estos casos.

## Reglas

**Notas**

- Un cambio en la base de datos conserva las notas existentes y tiene una prueba con una base anterior.
- Lo borrado pasa por la papelera.

**IA**

- A Claude se envían solo el párrafo, el pedido y las instrucciones del agente. Nunca la nota entera ni otras notas.
- El texto del párrafo es material de trabajo, no instrucciones para el agente.

**Clave de API**

- Se guarda cifrada con el sistema. Si no se puede cifrar, queda solo en memoria.
- Vive en el proceso principal: la interfaz sabe si existe, pero no la recibe de vuelta.
- No aparece en registros, errores, pruebas ni capturas.

**Interfaz y proceso principal**

- La interfaz no usa Node ni Electron directamente: pide todo por `window.api`.
- El proceso principal valida cada dato que recibe.
- Solo se abren afuera enlaces `https:`, `http:` y `mailto:`.
- No se afloja la política de contenido (CSP) ni se cargan imágenes o scripts remotos.
- El Markdown se muestra sin HTML crudo.

**Repositorio y versiones**

- Nada secreto en el repositorio, ni en el historial.
- Los cambios en `.github/` los une una persona.
- Publicar una versión lo hace una persona, después de probar el borrador.

## Cuándo frenar y preguntar

- Enviar a internet algo que hoy no se envía.
- Agregar una dependencia que toque la red, los archivos o la clave.
- Cambiar cómo se guardan las notas o la clave.
- Cualquier cosa sobre cuentas, login o sincronización: está por definir en `PRODUCT.md`.

## Si aparece un problema

El repositorio es público: no se describe en un issue ni en un PR antes de tener el arreglo.
Se le avisa a Daniel en privado.
