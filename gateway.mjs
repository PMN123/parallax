// Server-side only. Importing this module performs no I/O.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { promisify } from 'node:util'

const filePath = 'data/observations.csv'
const feedRepo = 'PMN123/parallax'
const contentsPath = repo => `/repos/${repo}/contents/${filePath}`
export const feedPath = contentsPath(feedRepo)
const maxFile = 64 * 1024
const maxEnvelope = 128 * 1024
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

export function gitBlob(bytes) {
  return createHash('sha1').update(`blob ${Buffer.byteLength(bytes)}\0`).update(bytes).digest('hex')
}

// Never propagate discovery output, upstream error bodies, URLs or raw exceptions.
const messages = {
  CONFIG: 'Expected a reviewed repository and connection ID.',
  DISCOVERY: 'Connector discovery failed.',
  UNAVAILABLE: 'The connector is unavailable to this Sprite.',
  RESTRICTED: 'Discovery reported that this Sprite does not have access.',
  AUTH: 'The gateway or provider rejected authentication.',
  MISMATCH: 'The discovered gateway differs from the approved connection.',
  DENIED: 'The connector denied the observation request.',
  MISSING: 'The observation file or gateway was unavailable.',
  RATE_LIMIT: 'The connector rate limit was reached.',
  UPSTREAM: 'The connector returned an unexpected status or redirect.',
  TIMEOUT: 'The connector request timed out.',
  TRANSPORT: 'The connector request failed.',
  TOO_LARGE: 'The observation response exceeds the size limit.',
  INVALID: 'Expected a valid UTF-8 observation file from GitHub.',
  INTEGRITY: 'The file does not match its Git blob ID.',
}

class GatewayError extends Error {
  constructor(code) {
    super(messages[code])
    this.code = code
  }
}

async function findConnector(query, run=promisify(execFile)) {
  const { stdout } = await run('sprite-env', ['connectors', 'find', query], {
    encoding: 'utf8', timeout: 3000, killSignal: 'SIGKILL', maxBuffer: 64 * 1024,
    env: { PATH: process.env.PATH },
  })
  return JSON.parse(stdout)
}

export const discoverGitHub = run => findConnector('github', run)
export const discoverFeed = run => findConnector('parallax-feed', run)

async function reviewedGateway(connectionId, provider, discover) {
  let result
  try {
    result = await discover()
  } catch {
    throw new GatewayError('DISCOVERY')
  }
  if (result?.match === 'restricted') throw new GatewayError('RESTRICTED')
  if (result?.match !== 'connected') throw new GatewayError('UNAVAILABLE')
  const base = `http://sprite.internal/v1/gateway/${provider}/${connectionId}`
  const found = result.connector?.gateway_base_url
  if (found !== base && found !== base + '/') throw new GatewayError('MISMATCH')
  return base
}

async function readEnvelope(response) {
  const status = response.status
  let error
  if (response.redirected || status !== 200) {
    error = { 401: 'AUTH', 403: 'DENIED', 404: 'MISSING', 429: 'RATE_LIMIT' }[status] ?? 'UPSTREAM'
  } else if (Number(response.headers.get('content-length')) > maxEnvelope) {
    error = 'TOO_LARGE'
  } else if (!response.body || !/^application\/(?:vnd\.github\+)?json(?:;|$)/i.test(response.headers.get('content-type'))) {
    error = 'INVALID'
  }
  if (error) {
    response.body?.cancel().catch(() => {})
    throw new GatewayError(error)
  }

  // Content-Length can be absent or refer to compressed bytes. Bound the stream too.
  const bytes = Buffer.alloc(maxEnvelope)
  let size = 0
  for await (const chunk of response.body) {
    if (size + chunk.length > maxEnvelope) throw new GatewayError('TOO_LARGE')
    bytes.set(chunk, size)
    size += chunk.length
  }
  try {
    return JSON.parse(utf8.decode(bytes.subarray(0, size)))
  } catch {
    throw new GatewayError('INVALID')
  }
}

function decodeFile(file) {
  if (file?.type !== 'file' || file.path !== filePath || file.submodule_git_url || file.target ||
      file.encoding !== 'base64' || typeof file.content !== 'string' ||
      typeof file.sha !== 'string' || !/^[a-f0-9]{40}$/.test(file.sha) ||
      !Number.isSafeInteger(file.size) || file.size < 1) {
    throw new GatewayError('INVALID')
  }
  if (file.size > maxFile) throw new GatewayError('TOO_LARGE')

  // GitHub wraps Base64 lines. A canonical round trip rejects permissive Buffer decodes.
  const encoded = file.content.replace(/\r?\n/g, '')
  const bytes = Buffer.from(encoded, 'base64')
  if (bytes.length !== file.size || bytes.toString('base64') !== encoded || bytes.includes(0)) {
    throw new GatewayError('INVALID')
  }
  const blob = gitBlob(bytes)
  if (blob !== file.sha) throw new GatewayError('INTEGRITY')
  try {
    return { csv: utf8.decode(bytes), sha: blob }
  } catch {
    throw new GatewayError('INVALID')
  }
}

export function checkedConfig(config) {
  const { repo, connectionId, feedProvider } = config ?? {}
  if (typeof repo !== 'string' || !/^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_][a-z0-9_.-]{0,99}$/i.test(repo) ||
      /\.git$/i.test(repo) || typeof connectionId !== 'string' || !/^[a-z0-9_-]{1,128}$/i.test(connectionId)) {
    throw new GatewayError('CONFIG')
  }
  if (feedProvider === undefined) return {repo,connectionId}
  // Pin the literal provider segment reviewed by the operator. An empty
  // setting or unexpected route must never fall back to GitHub OAuth.
  if (repo !== feedRepo || !['custom_api','custom-api','custom','parallax-feed'].includes(feedProvider)) {
    throw new GatewayError('CONFIG')
  }
  return {repo,connectionId,feedProvider}
}

async function fetchFile(url, fetchImpl, timeout, headers) {
  const signal = AbortSignal.timeout(timeout)
  try {
    const response = await fetchImpl(url, { method: 'GET', redirect: 'manual', credentials: 'omit', signal, headers })
    return decodeFile(await readEnvelope(response))
  } catch (error) {
    if (error instanceof GatewayError) throw error
    if (signal.aborted || error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new GatewayError('TIMEOUT')
    }
    throw new GatewayError('TRANSPORT')
  }
}

const gitHeaders = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2026-03-10' }

// Called only by the separate feed service. Never a fallback for a connector failure.
export function readPublicFeed(fetchImpl = fetch) {
  return fetchFile('https://api.github.com'+feedPath, fetchImpl, 3500,
    {...gitHeaders, 'User-Agent':'Parallax-Benchmark-Feed'})
}

/** Config is trusted server-side policy. The caller must validate CSV semantics separately. */
export async function readObservations(config, { discover, fetchImpl = fetch } = {}) {
  const {repo,connectionId,feedProvider}=checkedConfig(config)
  const base = await reviewedGateway(connectionId, feedProvider ?? 'github',
    discover ?? (feedProvider ? discoverFeed : discoverGitHub))
  return fetchFile(base+contentsPath(repo), fetchImpl, 5000, feedProvider ? {Accept:'application/json'} : {...gitHeaders})
}
