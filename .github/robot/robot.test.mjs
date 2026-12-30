import test from 'node:test'
import assert from 'node:assert/strict'
import { anotarRevision, pedirNuevaRevision, unirRevisados } from './robot.mjs'

const context = { repo: { owner: 'org', repo: 'notedrop' } }
const core = { info: () => undefined, warning: () => undefined }
const REVISADO = { context: 'Revisión del PR', state: 'success' }

const pr = (cambios = {}) => ({
  number: 1,
  draft: false,
  labels: [{ name: 'revisado' }],
  head: { sha: 'abc', repo: { full_name: 'org/notedrop' } },
  ...cambios
})
const deFork = pr({ head: { sha: 'abc', repo: { full_name: 'otro/notedrop' } } })

const corrida = (conclusion, cambios = {}) => ({
  path: '.github/workflows/ci.yml',
  status: 'completed',
  conclusion,
  created_at: '2026-01-01T00:00:00Z',
  ...cambios
})
const instaladores = (conclusion, cambios) =>
  corrida(conclusion, { path: '.github/workflows/instaladores.yml', ...cambios })

const error = (status) => Object.assign(new Error(`HTTP ${status}`), { status })

// GitHub simulado: anota lo que el robot le pide
function githubCon({
  prs = [pr()],
  corridas = [corrida('success')],
  estados = { abc: [REVISADO] },
  archivos = [{ filename: 'src/main/index.ts' }],
  versiones = { antes: '0.1.0', union: '0.1.0' },
  alUnir = () => {},
  alQuitar = () => {}
} = {}) {
  const pedidos = { unidos: [], enMaster: [], quitadas: [], estados: [], listas: [], corridas: [] }
  const rest = {
    pulls: {
      list: 'list',
      listFiles: 'listFiles',
      merge: async (p) => {
        alUnir(p)
        pedidos.unidos.push(p)
        return { data: { sha: 'union' } }
      }
    },
    actions: {
      listWorkflowRunsForRepo: async (p) => {
        pedidos.corridas.push(p)
        return { data: { workflow_runs: corridas } }
      },
      createWorkflowDispatch: async ({ ref, workflow_id }) => {
        pedidos.enMaster.push(`${workflow_id}@${ref}`)
      }
    },
    repos: {
      getCombinedStatusForRef: async ({ ref }) => ({ data: { statuses: estados[ref] ?? [] } }),
      createCommitStatus: async (p) => pedidos.estados.push(p),
      getCommit: async () => ({ data: { parents: [{ sha: 'antes' }, { sha: 'abc' }] } }),
      getContent: async ({ ref }) => ({
        data: {
          content: Buffer.from(JSON.stringify({ version: versiones[ref] })).toString('base64')
        }
      })
    },
    issues: {
      removeLabel: async (p) => {
        alQuitar(p)
        pedidos.quitadas.push([p.issue_number, p.name])
      }
    }
  }
  const paginate = async (ruta, p) => {
    if (ruta === 'listFiles') return archivos
    pedidos.listas.push(p)
    return prs
  }
  return { pedidos, github: { rest, paginate } }
}

test('une un PR revisado y en verde, y prueba master', async () => {
  const { github, pedidos } = githubCon()
  await unirRevisados({ github, context, core })
  assert.equal(pedidos.unidos.length, 1)
  assert.equal(pedidos.unidos[0].pull_number, 1)
  assert.equal(pedidos.unidos[0].sha, 'abc')
  assert.deepEqual(pedidos.enMaster, ['ci.yml@master'])
  assert.equal(pedidos.listas[0].base, 'master')
  assert.equal(pedidos.listas[0].state, 'open')
  assert.equal(pedidos.corridas[0].event, 'pull_request')
  assert.equal(pedidos.corridas[0].head_sha, 'abc')
})

test('si el PR sube la versión, también pide los instaladores', async () => {
  const { github, pedidos } = githubCon({
    corridas: [corrida('success'), instaladores('success')],
    versiones: { antes: '0.1.0', union: '0.2.0' }
  })
  await unirRevisados({ github, context, core })
  assert.deepEqual(pedidos.enMaster, ['ci.yml@master', 'instaladores.yml@master'])
})

test('cuenta la última corrida de cada workflow', async () => {
  const { github, pedidos } = githubCon({
    corridas: [corrida('success', { created_at: '2026-01-02T00:00:00Z' }), corrida('cancelled')]
  })
  await unirRevisados({ github, context, core })
  assert.equal(pedidos.unidos.length, 1)
})

const quedanAfuera = {
  'en rojo': { corridas: [corrida('failure')] },
  'con pruebas canceladas': { corridas: [corrida('cancelled')] },
  'con pruebas en curso': { corridas: [corrida(null, { status: 'in_progress' })] },
  'sin pruebas': { corridas: [] },
  'con la última corrida en rojo': {
    corridas: [corrida('success'), corrida('failure', { created_at: '2026-01-02T00:00:00Z' })]
  },
  'con los instaladores en rojo': { corridas: [corrida('success'), instaladores('failure')] },
  'con los instaladores en curso': {
    corridas: [corrida('success'), instaladores(null, { status: 'in_progress' })]
  },
  'sin la etiqueta': { prs: [pr({ labels: [] })] },
  'con commits sin revisar': { estados: { anterior: [REVISADO] } },
  'en borrador': { prs: [pr({ draft: true })] },
  'de un fork': { prs: [deFork] },
  'de un fork borrado': { prs: [pr({ head: { sha: 'abc', repo: null } })] },
  'que cambia .github': { archivos: [{ filename: '.github/workflows/ci.yml' }] },
  'que saca un archivo de .github': {
    archivos: [{ filename: 'ci.yml', previous_filename: '.github/workflows/ci.yml' }]
  }
}

for (const [caso, datos] of Object.entries(quedanAfuera)) {
  test(`no une un PR ${caso}`, async () => {
    const { github, pedidos } = githubCon(datos)
    await unirRevisados({ github, context, core })
    assert.deepEqual(pedidos.unidos, [])
    assert.deepEqual(pedidos.enMaster, [])
  })
}

for (const status of [403, 405, 409]) {
  test(`si GitHub rechaza un PR con ${status}, sigue con el siguiente`, async () => {
    const { github, pedidos } = githubCon({
      prs: [pr(), pr({ number: 2 })],
      alUnir: ({ pull_number }) => {
        if (pull_number === 1) throw error(status)
      }
    })
    await unirRevisados({ github, context, core })
    assert.deepEqual(
      pedidos.unidos.map((p) => p.pull_number),
      [2]
    )
  })
}

test('una falla inesperada de GitHub hace fallar al robot', async () => {
  const { github } = githubCon({
    alUnir: () => {
      throw error(500)
    }
  })
  await assert.rejects(unirRevisados({ github, context, core }), /HTTP 500/)
})

test('la revisión queda anotada en el commit', async () => {
  const { github, pedidos } = githubCon()
  await anotarRevision({ github, context: { ...context, payload: { pull_request: pr() } } })
  assert.deepEqual(pedidos.estados, [{ ...context.repo, sha: 'abc', ...REVISADO }])
})

test('no anota la revisión de un fork', async () => {
  const { github, pedidos } = githubCon()
  await anotarRevision({ github, context: { ...context, payload: { pull_request: deFork } } })
  assert.deepEqual(pedidos.estados, [])
})

test('un commit nuevo quita la etiqueta', async () => {
  const { github, pedidos } = githubCon()
  await pedirNuevaRevision({ github, context: { ...context, payload: { pull_request: pr() } } })
  assert.deepEqual(pedidos.quitadas, [[1, 'revisado']])
})

test('un commit nuevo en un PR sin revisar no falla', async () => {
  const { github } = githubCon({
    alQuitar: () => {
      throw error(404)
    }
  })
  await assert.doesNotReject(
    pedirNuevaRevision({ github, context: { ...context, payload: { pull_request: pr() } } })
  )
})
