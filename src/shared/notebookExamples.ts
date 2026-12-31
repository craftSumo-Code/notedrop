/** The note a template leaves in a notebook, to show how to write the ones that go there. */
export type NotebookExample = { title: string; body: string }

// At the end: the list of notes shows how each one starts
const HINT = '> Nota de ejemplo: editala para usar el formato, o borrala cuando no la necesites.'

function example(title: string, body: string): NotebookExample {
  return { title: `Ejemplo: ${title}`, body: `${body}\n${HINT}\n` }
}

/** They talk about an online store, so they can't be taken for features of noteDrop. */
export const productExamples = {
  features: example(
    'Guardar productos en favoritos',
    `## Problema

Quien mira varios productos antes de decidirse tiene que buscarlos de nuevo cada vez que entra a la tienda.

## Propuesta

Agregar un corazón en cada producto y una página **Mis favoritos** con los que se marcaron.

## Criterios de aceptación

- [ ] El corazón aparece en la lista y en la página del producto
- [ ] Los favoritos siguen ahí al volver a entrar
- [ ] Un producto agotado se ve en la página, con un aviso

## Fuera de alcance

- Compartir la lista con otra persona
`
  ),
  bugs: example(
    'La búsqueda no encuentra "Lámpara" si se escribe sin tilde',
    `- **Versión:** 1.4.0
- **Sistema:** Chrome en Windows
- **Gravedad:** media

## Pasos para reproducirlo

1. Entrar a la tienda.
2. Escribir "lampara" en el buscador.

## Resultado esperado

Aparecen las lámparas.

## Resultado obtenido

La lista queda vacía.

## Notas

Con "lámpara", con tilde, sí aparecen.
`
  ),
  performance: example(
    'El catálogo tarda en abrir',
    `## Qué se nota

Con 5.000 productos, el catálogo tarda más de un segundo en aparecer.

## Mediciones

| Caso            | Antes    | Objetivo | Después |
| --------------- | -------- | -------- | ------- |
| 500 productos   | 120 ms   | 100 ms   |         |
| 5.000 productos | 1.400 ms | 200 ms   |         |

## Causa probable

Se cargan todas las fotos, aunque solo se vean veinte.

## Qué probar

- [ ] Cargar solo las fotos visibles
- [ ] Medir de nuevo con los mismos datos
`
  ),
  experiments: example(
    'Mostrar el costo de envío desde el principio',
    `## Hipótesis

Si mostramos el costo de envío en la página del producto, más personas van a terminar la compra.

## Cómo lo probamos

- **Duración:** dos semanas
- **Quiénes:** la mitad de las visitas ve el costo desde el principio
- **Qué medimos:** cuántas compras empezadas se terminan

## Resultado

| Grupo           | Compras empezadas | Compras terminadas |
| --------------- | ----------------- | ------------------ |
| Con el costo    |                   |                    |
| Sin el costo    |                   |                    |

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
    'Agregar y quitar productos del carrito',
    `## Qué se prueba

Que el carrito muestre siempre los productos y el total correctos.

## Casos

| Caso                 | Pasos                        | Resultado esperado          |
| -------------------- | ---------------------------- | --------------------------- |
| Agregar un producto  | Abrirlo y tocar Agregar      | Aparece en el carrito       |
| Cambiar la cantidad  | Pasar de 1 a 3               | El total se actualiza       |
| Quitar un producto   | Tocar Quitar en el carrito   | Sale y baja el total        |

## Resultado

- [ ] Probado en computadora
- [ ] Probado en celular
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

- Podés guardar productos en favoritos y verlos todos juntos.

## Mejoras

- El catálogo abre más rápido cuando hay muchos productos.

## Correcciones

- La búsqueda encuentra palabras con tilde aunque las escribas sin ella.
`
  ),
  decisions: example(
    'Cobrar con un servicio externo',
    `**Estado:** aceptada

## Contexto

La tienda tiene que aceptar tarjetas antes de abrir, y el equipo es chico.

## Opciones

- **Un servicio externo:** se conecta en pocos días, pero cobra una comisión por venta.
- **Un sistema propio:** no tiene comisión, pero lleva meses y hay que cuidar los datos de las tarjetas.

## Decisión

Usar un servicio externo.

## Consecuencias

- La tienda no guarda datos de tarjetas.
- Hay que sumar la comisión al calcular los precios.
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
