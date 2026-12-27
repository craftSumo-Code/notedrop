/** The app starts without notes; the tests ask for the sample ones unless `samples` is false. */
export function appEnv(dbPath: string, samples = true): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      env[key] = value
    }
  }
  delete env['ELECTRON_RUN_AS_NODE']
  delete env['ELECTRON_RENDERER_URL']
  delete env['NOTEDROP_SAMPLES']
  env['NOTEDROP_DB'] = dbPath
  if (samples) {
    env['NOTEDROP_SAMPLES'] = '1'
  }
  return env
}
