const RAMA = 'master'
const ETIQUETA = 'revisado'
const REVISION = 'Revisión del PR'
const BASE = 'Rama de destino'
const PRUEBAS = 'ci.yml'
const SEGUIMIENTO = 'revision.yml'
const INSTALADORES = 'instaladores.yml'

const esPropio = (pr, repo) => pr.head.repo?.full_name === `${repo.owner}/${repo.repo}`

const anotar = ({ github, repo, pr, ...estado }) =>
  github.rest.repos.createCommitStatus({ ...repo, sha: pr.head.sha, ...estado })

// La revisión queda anotada en el commit: uno posterior no la hereda, aunque conserve la etiqueta
export async function anotarRevision({ github, context }) {
  const pr = context.payload.pull_request
  if (!esPropio(pr, context.repo)) return
  await anotar({
    github,
    repo: context.repo,
    pr,
    state: 'success',
    context: REVISION,
    description: pr.base.ref // la revisión vale para esta rama de destino
  })
}

async function motivoSinRevision({ github, repo, sha }) {
  const { data } = await github.rest.repos.getCombinedStatusForRef({
    ...repo,
    ref: sha,
    per_page: 100
  })
  const estado = (nombre) => data.statuses.find(({ context }) => context === nombre)
  if (estado(BASE)) return 'cambió su rama de destino y necesita un commit nuevo'
  const revision = estado(REVISION)
  if (revision?.state !== 'success') return 'falta anotar la revisión, hay que volver a etiquetarlo'
  if (revision.description !== RAMA) return 'se revisó para otra rama de destino'
  return null
}

// Cuenta la última corrida de cada workflow: Instaladores solo corre si el PR toca lo que los define
async function pruebasEnVerde({ github, repo, sha }) {
  const { data } = await github.rest.actions.listWorkflowRunsForRepo({
    ...repo,
    event: 'pull_request',
    head_sha: sha,
    per_page: 100
  })
  const ultimas = new Map()
  for (const corrida of data.workflow_runs) {
    // Un fork puede abrir un PR con el mismo commit: sus corridas no cuentan
    if (corrida.head_repository?.full_name !== `${repo.owner}/${repo.repo}`) continue
    if (corrida.path === `.github/workflows/${SEGUIMIENTO}`) continue // no es una prueba
    const anterior = ultimas.get(corrida.path)
    if (!anterior || corrida.created_at > anterior.created_at) ultimas.set(corrida.path, corrida)
  }
  return (
    ultimas.has(`.github/workflows/${PRUEBAS}`) &&
    [...ultimas.values()].every((c) => c.status === 'completed' && c.conclusion === 'success')
  )
}

async function cambiaGithub({ github, repo, numero }) {
  const archivos = await github.paginate(github.rest.pulls.listFiles, {
    ...repo,
    pull_number: numero,
    per_page: 100
  })
  return archivos.some(({ filename, previous_filename: anterior }) =>
    [filename, anterior].some((ruta) => ruta?.startsWith('.github/'))
  )
}

async function versionEn({ github, repo, ref }) {
  const { data } = await github.rest.repos.getContent({ ...repo, path: 'package.json', ref })
  return JSON.parse(Buffer.from(data.content, 'base64').toString('utf8')).version
}

async function subeLaVersion({ github, repo, sha }) {
  const { data: commit } = await github.rest.repos.getCommit({ ...repo, ref: sha })
  const antes = await versionEn({ github, repo, ref: commit.parents[0].sha })
  return antes !== (await versionEn({ github, repo, ref: sha }))
}

// Lo que une el robot no dispara los workflows de master por sí solo: hay que pedirlos.
// Como el PR ya está cerrado, otra pasada no lo reintenta: si algo falla, avisa y sigue.
async function correrEnMaster({ github, repo, sha, numero, core }) {
  const pedir = async (workflow_id, haceFalta = async () => true) => {
    try {
      if (!(await haceFalta())) return
      await github.rest.actions.createWorkflowDispatch({ ...repo, workflow_id, ref: RAMA })
    } catch (error) {
      core.setFailed(
        `PR ${numero}: quedó unido, pero no se pudo pedir ${workflow_id}. Correlo a mano en ${RAMA}. ${error.message}`
      )
    }
  }
  await pedir(PRUEBAS)
  await pedir(INSTALADORES, () => subeLaVersion({ github, repo, sha }))
}

// Mira todos los PR abiertos en cada pasada: si se pierde un aviso, el siguiente lo recupera
export async function unirRevisados({ github, context, core }) {
  const { repo } = context
  const prs = await github.paginate(github.rest.pulls.list, {
    ...repo,
    state: 'open',
    base: RAMA,
    per_page: 100
  })

  for (const pr of prs) {
    const sha = pr.head.sha
    const conEtiqueta = pr.labels.some(({ name }) => name === ETIQUETA)
    if (!conEtiqueta) continue

    if (pr.draft || !esPropio(pr, repo)) {
      core.info(`PR ${pr.number}: ${pr.draft ? 'está en borrador' : 'viene de un fork'}.`)
      continue
    }
    const motivo = await motivoSinRevision({ github, repo, sha })
    if (motivo) {
      core.info(`PR ${pr.number}: ${motivo}.`)
      continue
    }
    if (!(await pruebasEnVerde({ github, repo, sha }))) {
      core.info(`PR ${pr.number}: revisado, pero sus pruebas no están en verde.`)
      continue
    }
    if (await cambiaGithub({ github, repo, numero: pr.number })) {
      core.warning(`PR ${pr.number}: cambia archivos de .github, hay que unirlo a mano.`)
      continue
    }

    let unido
    try {
      // Con `sha`, GitHub rechaza la unión si entró un commit después de mirar las pruebas
      unido = await github.rest.pulls.merge({
        ...repo,
        pull_number: pr.number,
        sha,
        merge_method: 'merge'
      })
    } catch (error) {
      // 403: sin permiso. 405: no se puede unir (conflictos). 409: cambió el PR
      if (![403, 405, 409].includes(error.status)) throw error
      core.warning(`PR ${pr.number}: GitHub no dejó unirlo. ${error.message}`)
      continue
    }
    core.info(`PR ${pr.number}: unido a ${RAMA}.`)
    await correrEnMaster({ github, repo, sha: unido.data.sha, numero: pr.number, core })
  }
}

export async function pedirNuevaRevision({ github, context }) {
  const pr = context.payload.pull_request
  // GitHub no repite las pruebas al cambiar la rama de destino: las verdes son contra la anterior
  if (context.payload.changes?.base && esPropio(pr, context.repo)) {
    await anotar({
      github,
      repo: context.repo,
      pr,
      state: 'failure',
      context: BASE,
      description: 'Cambió: subí un commit para repetir las pruebas'
    })
  }
  try {
    await github.rest.issues.removeLabel({
      ...context.repo,
      issue_number: pr.number,
      name: ETIQUETA
    })
  } catch (error) {
    if (error.status !== 404) throw error // 404: no estaba revisado
  }
}
