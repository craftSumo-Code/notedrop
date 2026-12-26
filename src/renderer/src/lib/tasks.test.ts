import { describe, expect, it } from 'vitest'
import { slashCommands } from './slash'
import { countTasks, findTasks } from './tasks'

const count = (...lines: string[]): [number, number] => {
  const { done, total } = countTasks(lines.join('\n'))
  return [done, total]
}

describe('countTasks', () => {
  it('cuenta hechas y totales, con [x] y [X]', () => {
    expect(count('- [ ] a', '- [x] b', '- [X] c', '- [x] d')).toEqual([3, 4])
  })

  it('sin tareas devuelve cero', () => {
    expect(count('')).toEqual([0, 0])
    expect(count('# Título', '- uno', 'texto [ ] y [x] suelto')).toEqual([0, 0])
  })

  it('acepta viñetas -, * y +, y listas numeradas', () => {
    expect(count('- [x] a', '* [ ] b', '+ [x] c', '1. [ ] d', '2) [x] e')).toEqual([3, 5])
  })

  it('cuenta las anidadas, con espacios o tabs', () => {
    expect(count('- [ ] a', '  - [x] b', '    - [x] c', '- d', '\t- [ ] e')).toEqual([2, 4])
    expect(count('1. uno', '', '    - [x] a')).toEqual([1, 1])
    expect(count('- - [x] dos niveles en una línea')).toEqual([1, 1])
  })

  it('no cuenta lo que no es un ítem de tarea', () => {
    expect(count('-[ ] a', '- [] b', '- [y] c', '- [x]d', '- [x](url)', '- a [ ] b')).toEqual([
      0, 0
    ])
    expect(count('[ ] sin viñeta', '* * *', '- \\[ ] escapada')).toEqual([0, 0])
  })

  it('"- [ ]" sin texto detrás no cuenta, incluido lo que inserta el menú "/"', () => {
    const snippet = slashCommands.find((c) => c.id === 'task')!.snippet.replace('|', '')
    expect(snippet).toBe('- [ ] ')
    expect(count(snippet)).toEqual([0, 0])
    expect(count('- [ ]', '- [x]   ')).toEqual([0, 0])
    expect(count(`${snippet}a`)).toEqual([0, 1])
  })

  it('ignora los bloques de código con ``` y ~~~', () => {
    expect(count('```md', '- [ ] a', '```', '- [x] b', '~~~', '- [ ] c', '~~~')).toEqual([1, 1])
  })

  it('un bloque solo lo cierra una valla del mismo tipo y al menos igual de larga', () => {
    expect(count('````', '```', '- [ ] a', '~~~~', '- [ ] b', '````', '- [x] c')).toEqual([1, 1])
    expect(count('```', '``` js', '- [ ] a', '```', '- [x] b')).toEqual([1, 1])
  })

  it('con un bloque sin cerrar, todo lo que sigue es código', () => {
    expect(count('- [x] a', '```', '- [ ] b', '', '- [ ] c')).toEqual([1, 1])
  })

  it('un bloque dentro de un ítem o una cita termina con su contenedor', () => {
    expect(count('- ```', '  - [ ] código', '- [x] a')).toEqual([1, 1])
    expect(count('> ```', '> - [ ] código', '- [x] a')).toEqual([1, 1])
    expect(count('- a', '  ~~~', '  - [ ] código', '  ~~~', '  - [x] b')).toEqual([1, 1])
  })

  it('ignora los bloques indentados con 4 espacios o un tab', () => {
    expect(count('    - [ ] a', '\t- [ ] b')).toEqual([0, 0])
    expect(count('texto', '', '    - [ ] a', '    - [x] b')).toEqual([0, 0])
    expect(count('# Título', '    - [ ] a')).toEqual([0, 0])
  })

  it('distingue el código indentado dentro de un ítem de una tarea anidada', () => {
    expect(count('- a', '', '      - [ ] código')).toEqual([0, 0])
    expect(count('- a', '', '    - [ ] anidada')).toEqual([0, 1])
    expect(count('-     - [ ] código')).toEqual([0, 0])
  })

  it('cuenta las tareas dentro de citas', () => {
    expect(count('> - [ ] a', '> - [x] b', '>> 1. [x] c', '> > ', '- > - [ ] d')).toEqual([2, 4])
    expect(count('>     - [ ] código')).toEqual([0, 0])
  })

  it('una línea que continúa un párrafo no abre una lista', () => {
    expect(count('texto', '2. [ ] a')).toEqual([0, 0])
    expect(count('texto', '    - [ ] a')).toEqual([0, 0])
    expect(count('texto', '1. [ ] a', '2. [x] b')).toEqual([1, 2])
    expect(count('> cita', '- [ ] a')).toEqual([0, 1])
  })

  it('acepta saltos de línea de Windows', () => {
    expect(countTasks('```\r\n- [ ] a\r\n```\r\n- [x] b\r\n')).toEqual({ done: 1, total: 1 })
  })
})

describe('findTasks', () => {
  const find = (...lines: string[]): [boolean, number, number][] =>
    findTasks(lines.join('\n')).map((task) => [task.done, task.firstLine, task.lastLine])

  it('dice en qué línea está cada tarea', () => {
    expect(find('# Título', '- [x] a', '- [ ] b', '', '> 1. [X] c')).toEqual([
      [true, 1, 1],
      [false, 2, 2],
      [true, 4, 4]
    ])
  })

  it('incluye las líneas en las que sigue el texto de la tarea', () => {
    expect(find('- [x] a', '  sigue', 'y sigue', '', '  otro párrafo')).toEqual([[true, 0, 2]])
  })

  it('no incluye lo que cuelga de la tarea', () => {
    expect(find('- [x] a', '  - b', '    sigue b')).toEqual([[true, 0, 0]])
    expect(find('- [x] a', '  - [ ] b', '    sigue b')).toEqual([
      [true, 0, 0],
      [false, 1, 2]
    ])
    expect(find('- [x] a', '  > cita', '  > sigue')).toEqual([[true, 0, 0]])
    expect(find('- [x] a', '  ```', '  código', '  ```', '  texto')).toEqual([[true, 0, 0]])
    expect(find('- [x] a', '# Título', 'texto')).toEqual([[true, 0, 0]])
  })
})
