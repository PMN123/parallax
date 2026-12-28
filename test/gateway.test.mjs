import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readObservations } from '../gateway.mjs'

const config = { repo: 'demo-org/sky_log.2', connectionId: 'conn_example' }
const base = 'http://sprite.internal/v1/gateway/github/conn_example'
const connected = { match: 'connected', connector: { gateway_base_url: base } }
const csv = 'run,name\r\n42,Étoile\r\n'
const sha = '45f34ac59c1b17a7cc9a2c2fbf3367ec0f5c32b9' // git hash-object --stdin
const file = {
  type: 'file', path: 'data/observations.csv', encoding: 'base64', sha, size: Buffer.byteLength(csv),
  content: Buffer.from(csv).toString('base64').replace(/.{12}/g, '$&\n') + '\r\n',
  download_url: 'https://unused.invalid/ignored',
}

function withBytes(bytes) {
  return {
    ...file, content: bytes.toString('base64'), size: bytes.length,
    sha: createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),
  }
}

// Both dependencies are always supplied. No subprocesses, provider credentials or network.
const request = (fetchImpl) => readObservations(config, { discover: async () => connected, fetchImpl })
const readFile = (value) => request(async () => Response.json(value))

test('one credential-free GET to the pinned Sprite gateway, preserving UTF-8 and CRLF', async () => {
  const calls = []
  const got = await request(async (url, options) => {
    calls.push({ url, options })
    return Response.json(file)
  })
  assert.deepEqual(got, { csv, sha })
  assert.equal(calls.length, 1)
  const [{ url, options }] = calls
  assert.equal(url, base + '/repos/demo-org/sky_log.2/contents/data/observations.csv')
  assert.equal(options.method, 'GET')
  assert.equal(options.redirect, 'manual')
  assert.equal(options.credentials, 'omit')
  assert.deepEqual(options.headers, { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2026-03-10' })
  assert.ok(options.signal instanceof AbortSignal)
})

test('invalid config fails before discovery or transport', async () => {
  let calls = 0
  const record = () => { calls++ }
  const cases = [
    undefined, null, {}, { ...config, connectionId: '' }, { ...config, connectionId: '../other' },
    { ...config, connectionId: ['conn_example'] }, { ...config, connectionId: 'a'.repeat(129) },
    ...['demo', '../demo', 'a/..', 'a/b.git', 'a/b?ref=evil', 'a/b#x', 'a/b/c', 'a/%2e', 'a/b\n']
      .map(repo => ({ ...config, repo })),
  ]
  for (const input of cases) {
    await assert.rejects(readObservations(input, { discover: record, fetchImpl: record }), { code: 'CONFIG' })
  }
  assert.equal(calls, 0)
})

test('no request for ungranted connectors, wrong accounts, providers, origins or extra paths', async () => {
  let attempts = 0
  async function reject(result, code) {
    await assert.rejects(readObservations(config, {
      discover: async () => result, fetchImpl: () => { attempts++ },
    }), { code })
  }
  await reject({match:'restricted'},'RESTRICTED')
  for (const match of ['none', 'available', 'unknown', undefined]) {
    await reject({ ...connected, match }, 'UNAVAILABLE')
  }
  for (const url of [
    undefined, base + '2', base + '/other', base + '?x', base + '#', base.replace('github', 'slack'),
    base.replace('sprite.internal', 'sprite.internal.example'), base.replace('http:', 'https:'),
    base.replace('sprite.internal', 'info@sprite.internal'), base.replace('github', 'github/../github'),
  ]) {
    await reject({ match: 'connected', connector: { gateway_base_url: url } }, 'MISMATCH')
  }
  assert.equal(attempts, 0)
})

test('errors hide discovery output, gateway details and underlying exceptions', async () => {
  const marker = 'UNTRUSTED_OUTPUT'
  const failure = async () => { throw new Error(marker) }
  for (const [promise, code] of [
    [readObservations(config, { discover: failure, fetchImpl: failure }), 'DISCOVERY'],
    [request(failure), 'TRANSPORT'],
    [request(async () => { throw new DOMException(marker, 'TimeoutError') }), 'TIMEOUT'],
    [request(async () => new Response(marker, { status: 403 })), 'DENIED'],
  ]) {
    await assert.rejects(promise, error => {
      assert.equal(error.code, code)
      assert.doesNotMatch(error.stack, /UNTRUSTED_OUTPUT|sprite\.internal|conn_example/)
      assert.equal(error.cause, undefined)
      return true
    })
  }
})

test('HTTP failures stop after one attempt and discard the response body', async () => {
  for (const [status, code] of [
    [302, 'UPSTREAM'], [401, 'AUTH'], [403, 'DENIED'], [404, 'MISSING'],
    [429, 'RATE_LIMIT'], [502, 'UPSTREAM'], [206, 'UPSTREAM'],
  ]) {
    let calls = 0
    const response = Response.json(file, { status, headers: { Location: 'https://unused.invalid/' } })
    await assert.rejects(request(async () => { calls++; return response }), { code })
    assert.equal(calls, 1)
    assert.ok(response.bodyUsed)
  }
})

test('rejects wrong media type, malformed JSON, incomplete streams and invalid file envelopes', async () => {
  await assert.rejects(request(async () => new Response(JSON.stringify(file))), { code: 'INVALID' })
  await assert.rejects(request(async () => new Response('{', {
    headers: { 'Content-Type': 'application/json' },
  })), { code: 'INVALID' })
  const broken = new ReadableStream({ start(controller) { controller.error(new Error('broken stream')) } })
  await assert.rejects(request(async () => new Response(broken, {
    headers: { 'Content-Type': 'application/json' },
  })), { code: 'TRANSPORT' })
  for (const value of [
    null, [], {}, { ...file, type: 'symlink' }, { ...file, path: 'other.csv' },
    { ...file, encoding: 'none' }, { ...file, submodule_git_url: 'other' }, { ...file, target: 'other' },
    { ...file, sha: 'x' }, { ...file, size: '2' }, { ...file, size: file.size - 1 },
    { ...file, content: file.content + '!' }, { ...file, content: file.content.replace(/=/g, '') },
    withBytes(Buffer.from([255])), withBytes(Buffer.from([0])), withBytes(Buffer.alloc(0)),
  ]) {
    await assert.rejects(readFile(value), { code: 'INVALID' })
  }
  await assert.rejects(readFile({ ...file, sha: '0'.repeat(40) }), { code: 'INTEGRITY' })
})

test('bounds declared and streamed envelope size independently and caps decoded bytes', async () => {
  const headers = { 'Content-Type': 'application/json' }
  await assert.rejects(request(async () => Response.json(file, {
    headers: { 'Content-Length': '131073' },
  })), { code: 'TOO_LARGE' })
  let cancelled = false
  const stream = new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(8192)) },
    cancel() { cancelled = true },
  })
  await assert.rejects(request(async () => new Response(stream, { headers })), { code: 'TOO_LARGE' })
  assert.ok(cancelled)
  const bytes = Buffer.alloc(65536, 65)
  assert.equal((await readFile(withBytes(bytes))).csv, bytes.toString())
  await assert.rejects(readFile(withBytes(Buffer.alloc(65537, 65))), { code: 'TOO_LARGE' })
})
