const RAMA = 'master'
const ETIQUETA = 'revisado'
const REVISION = 'Revisión del PR'
const PRUEBAS = 'ci.yml'
const INSTALADORES = 'instaladores.yml'

const esPropio = (pr, repo) => pr.head.repo?.full_name === `${repo.owner}/${repo.repo}`

// La revisión queda anotada en el commit: uno posterior no la hereda, aunque conserve la etiqueta
export async function anotarRevision({ github, context }) {
  const pr = context.payload.pull_request
  if (!esPropio(pr, context.repo)) return
  await github.rest.repos.createCommitStatus({
    ...context.repo,
    sha: pr.head.sha,
    state: 'success',
    context: REVISION
  })
}

async function commitRevisado({ github, repo, sha }) {
  const { data } = await github.rest.repos.getCombinedStatusForRef({
    ...repo,
    ref: sha,
    per_page: 100
  })
  return data.statuses.some(({ context, state }) => context === REVISION && state === 'success')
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

// Lo que une el robot no dispara los workflows de master por sí solo: hay que pedirlos
async function correrEnMaster({ github, repo, sha }) {
  const pedir = (workflow_id) =>
    github.rest.actions.createWorkflowDispatch({ ...repo, workflow_id, ref: RAMA })

  await pedir(PRUEBAS)

  const { data: commit } = await github.rest.repos.getCommit({ ...repo, ref: sha })
  const antes = await versionEn({ github, repo, ref: commit.parents[0].sha })
  const ahora = await versionEn({ github, repo, ref: sha })
  if (antes !== ahora) await pedir(INSTALADORES)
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
    if (!conEtiqueta || !esPropio(pr, repo) || pr.draft) continue

    if (!(await commitRevisado({ github, repo, sha }))) {
      core.info(`PR ${pr.number}: tiene commits sin revisar.`)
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
    await correrEnMaster({ github, repo, sha: unido.data.sha })
  }
}

export async function pedirNuevaRevision({ github, context }) {
  try {
    await github.rest.issues.removeLabel({
      ...context.repo,
      issue_number: context.payload.pull_request.number,
      name: ETIQUETA
    })
  } catch (error) {
    if (error.status !== 404) throw error // 404: no estaba revisado
  }
}
