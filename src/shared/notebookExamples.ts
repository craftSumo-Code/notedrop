/** The note a template leaves in a notebook, to show how to write the ones that go there. */
export type NotebookExample = { title: string; body: string }

// At the end: the list of notes shows how each one starts
const HINT = '> Nota de ejemplo: editala para usar el formato, o borrala cuando no la necesites.'

function example(title: string, body: string): NotebookExample {
  return { title: `Ejemplo: ${title}`, body: `${body}\n${HINT}\n` }
}

export const productExamples = {
  features: example(
    'Exportar notas a PDF',
    `## Problema

Para compartir una nota con alguien que no usa la app hay que copiar el texto a mano, y se pierde el formato.

## Propuesta

Agregar **Exportar a PDF** al menú de la nota. El archivo sale con el mismo aspecto que la vista previa.

## Criterios de aceptación

- [ ] La opción aparece en el menú de cada nota
- [ ] Se respetan los títulos, las listas y las tablas
- [ ] Si falla, se muestra un aviso y la nota no cambia

## Fuera de alcance

- Exportar varias notas a la vez
`
  ),
  bugs: example(
    'La búsqueda no encuentra palabras con tilde',
    `- **Versión:** 1.4.0
- **Sistema:** macOS 15
- **Gravedad:** media

## Pasos para reproducirlo

1. Crear una nota con el título "Reunión".
2. Escribir "reunion" en el buscador.

## Resultado esperado

La nota aparece en la lista.

## Resultado obtenido

La lista queda vacía.

## Notas

Con "reunión", con tilde, sí aparece.
`
  ),
  performance: example(
    'La lista tarda en abrir con muchas notas',
    `## Qué se nota

Con 5.000 notas, la lista tarda más de un segundo en aparecer.

## Mediciones

| Caso        | Antes    | Objetivo | Después |
| ----------- | -------- | -------- | ------- |
| 500 notas   | 120 ms   | 100 ms   |         |
| 5.000 notas | 1.400 ms | 200 ms   |         |

## Causa probable

Se dibujan todas las filas, aunque solo se vean veinte.

## Qué probar

- [ ] Dibujar solo las filas visibles
- [ ] Medir de nuevo con los mismos datos
`
  ),
  experiments: example(
    'Mostrar una guía en el primer uso',
    `## Hipótesis

Si mostramos una guía de tres pasos al abrir la app, más personas van a crear su primera nota.

## Cómo lo probamos

- **Duración:** dos semanas
- **Quiénes:** la mitad de las personas nuevas ve la guía
- **Qué medimos:** cuántas crean una nota el primer día

## Resultado

| Grupo    | Personas | Crearon una nota |
| -------- | -------- | ---------------- |
| Con guía |          |                  |
| Sin guía |          |                  |

## Conclusión

Completar al terminar: ¿se queda, se cambia o se descarta?
`
  ),
  refactoring: example(
    'Unificar los diálogos de confirmación',
    `## Situación actual

Hay cuatro diálogos de confirmación casi iguales. Cada cambio hay que repetirlo cuatro veces.

## Cómo debería quedar

Un solo componente que recibe el título, el texto y la acción.

## Pasos

- [ ] Crear el componente común
- [ ] Reemplazar los diálogos de a uno
- [ ] Borrar los que quedaron sin uso

## Cómo saber que no se rompió nada

Las pruebas actuales pasan sin cambios y los diálogos se ven igual que antes.
`
  ),
  testing: example(
    'Crear y borrar una nota',
    `## Qué se prueba

Que una nota se pueda crear, borrar y recuperar sin perder el texto.

## Casos

| Caso              | Pasos                     | Resultado esperado     |
| ----------------- | ------------------------- | ---------------------- |
| Crear una nota    | Nueva nota, escribir      | Aparece en la lista    |
| Borrar una nota   | Mover a la papelera       | Sale de la lista       |
| Recuperar la nota | Restaurar de la papelera  | Vuelve con su texto    |

## Resultado

- [ ] Probado en macOS
- [ ] Probado en Windows
`
  ),
  chores: example(
    'Actualizar las dependencias del mes',
    `**Cada cuánto:** una vez por mes

## Tareas

- [ ] Revisar qué dependencias tienen versión nueva
- [ ] Actualizar primero las que corrigen problemas de seguridad
- [ ] Correr las pruebas
- [ ] Anotar lo que no se pudo actualizar

## Pendiente para la próxima

- La librería de gráficos cambia de versión mayor: necesita una tarea propia.
`
  ),
  releaseNotes: example(
    'Versión 1.5.0',
    `Una o dos oraciones sobre lo más importante de esta versión, para quien usa el producto.

## Nuevo

- Podés exportar una nota a PDF desde su menú.

## Mejoras

- La lista abre más rápido cuando hay muchas notas.

## Correcciones

- La búsqueda encuentra palabras con tilde aunque las escribas sin ella.
`
  ),
  decisions: example(
    'Guardar los datos en la computadora',
    `**Estado:** aceptada

## Contexto

Hay que elegir dónde guardar las notas. La app tiene que funcionar sin conexión.

## Opciones

- **En la computadora:** funciona sin internet y es simple, pero no sincroniza.
- **En un servidor:** sincroniza entre dispositivos, pero necesita cuentas y conexión.

## Decisión

Guardarlas en la computadora.

## Consecuencias

- No hace falta crear una cuenta.
- La sincronización queda para más adelante.
`
  )
}

/** One note per task: it goes from one notebook to the next as the work advances. */
export const projectTaskExamples = {
  ideas: example(
    'Avisar cuando vuelve a haber stock',
    `Lo que quizás se haga más adelante. Alcanza con contar la idea y para qué serviría.

## Idea

Que quien busca un producto agotado pueda dejar su correo y recibir un aviso.

## Para qué

Hoy esas ventas se pierden.

## Antes de pasarla a Por hacer

- ¿Cuántas personas lo pidieron?
- ¿Se puede hacer con la herramienta de correo que ya usamos?
`
  ),
  todo: example(
    'Agregar el pago con tarjeta',
    `Lo que ya se decidió hacer. Al empezar, mové la nota a **En curso**.

- **Responsable:** Ana
- **Fecha límite:** 15 de marzo
- **Prioridad:** alta

## Qué hay que hacer

Que se pueda pagar con tarjeta al terminar una compra.

## Pasos

- [ ] Abrir la cuenta para cobrar
- [ ] Agregar la opción en la pantalla de pago
- [ ] Probar con una compra real

## Está lista cuando

Una persona puede pagar con tarjeta y recibe el comprobante por correo.
`
  ),
  doing: example(
    'Diseñar la página de inicio',
    `Lo que se está haciendo ahora. Conviene tener pocas a la vez.

- **Responsable:** Bruno
- **Fecha límite:** 8 de marzo
- **Prioridad:** media

## Pasos

- [x] Elegir los productos destacados
- [x] Dibujar la versión para computadora
- [ ] Dibujar la versión para celular

## Avances

- **3 de marzo:** quedó aprobada la versión para computadora.

## Qué la frena

Faltan las fotos de dos productos.
`
  ),
  review: example(
    'Escribir las preguntas frecuentes',
    `Lo que está terminado y falta que alguien lo mire.

- **Responsable:** Carla
- **Revisa:** Ana

## Qué revisar

- [ ] Las respuestas sobre envíos son correctas
- [ ] Se entiende cómo pedir un cambio

## Comentarios

- Agregar cuánto tarda un envío al interior.
`
  ),
  done: example(
    'Comprar el dominio de la tienda',
    `Lo que ya se terminó. Anotá el resultado para encontrarlo después.

- **Responsable:** Ana
- **Terminada:** 1 de marzo

## Resultado

El dominio está a nombre de la empresa y se renueva solo cada año.

## Para recordar

La factura llega al correo de administración.
`
  )
}
