import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mkdtemp,unlink,rmdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {feedService} from '../feed.mjs'
import {discoverFeed,readObservations} from '../gateway.mjs'
import {application,diskState} from '../server.mjs'
import {verifyService} from '../tools/proof.mjs'

const path = '/repos/PMN123/parallax/contents/data/observations.csv'
const config = {repo:'PMN123/parallax', connectionId:'conn_fixture', feedProvider:'custom_api'}
const gateway = 'http://sprite.internal/v1/gateway/custom_api/conn_fixture'
const connected = {match:'connected', connector:{gateway_base_url:gateway}}
const csv = readFileSync(new URL('../data/recorded.csv',import.meta.url))
const file = {
  type:'file', path:'data/observations.csv', encoding:'base64', size:csv.length,
  content:csv.toString('base64'), sha:'96c62642e06202a2dc88b58011300e9540489a23',
}

// Dispatch through the real HTTP handlers without opening sockets.
function request(server,url,method='GET',headers={}) {
  return new Promise(resolve => {
    const response = {
      setHeader(){},
      writeHead(status,fields){ Object.assign(this,{status,fields}); return this },
      end(body){ resolve(new Response(body,{status:this.status,headers:this.fields})) },
    }
    server.emit('request',{method,url,headers},response)
  })
}

test('custom connector and separate feed produce a verified server snapshot with one fixed read', async () => {
  const calls = []
  const feed = feedService(async (url,options) => {
    calls.push({url,options})
    return Response.json({...file,download_url:'https://unused.invalid/',extra:'discard'})
  })
  const discovery = []
  const app = await application({mode:'sprite',config,transport:{
    discover:()=>discoverFeed(async (program,args) => {
      discovery.push([program,args])
      return {stdout:JSON.stringify(connected)}
    }),
    fetchImpl:async (url,options) => {
      calls.push({url,options})
      const reply = await request(feed,url.slice(gateway.length),options.method,
        {'x-test-private':'discard',cookie:'discard',authorization:'discard'})
      assert.deepEqual(await reply.clone().json(),file)
      return reply
    },
  }})
  await verifyService(async url => {
    const reply = await request(app,url)
    return {status:reply.status,body:await reply.text()}
  },'full')
  assert.deepEqual(discovery,[['sprite-env',['connectors','find','parallax-feed']]])
  assert.deepEqual(calls.map(c=>c.url),[gateway+path,'https://api.github.com'+path])
  for (const {options} of calls) {
    assert.equal(options.method,'GET')
    assert.equal(options.credentials,'omit')
    assert.equal(options.redirect,'manual')
    assert.ok(options.signal instanceof AbortSignal)
    assert.doesNotMatch(JSON.stringify(options.headers),/discard|authorization|cookie/i)
  }
})

test('feed rejects an alternate repo, path, ref, method or body before upstream access', async () => {
  let calls = 0
  const feed = feedService(async () => { calls++ })
  for (const url of [path+'?ref=other',path+'/',path.replace('PMN123','other'),'/','/healthz']) {
    assert.equal((await request(feed,url)).status,404)
  }
  for (const method of ['POST','PUT','HEAD','DELETE']) assert.equal((await request(feed,path,method)).status,405)
  for (const headers of [{'content-length':'4'},{'transfer-encoding':'chunked'}]) {
    assert.equal((await request(feed,path,'GET',headers)).status,400)
  }
  assert.equal(calls,0)
})

test('a failed or corrupt public read returns neither provider details nor stale evidence', async () => {
  for (const fetchImpl of [async()=>Response.json({...file,sha:'0'.repeat(40)}),
    async()=>new Response('private error',{status:302}),async()=>{throw Error('private error')}]) {
    const reply = await request(feedService(fetchImpl),path)
    assert.equal(reply.status,502)
    assert.equal(await reply.text(),'')
  }
})

test('feed mode pins repository, provider and connection and never falls back after denial', async () => {
  let calls = 0
  const fetchImpl = async () => { calls++; return new Response('',{status:403}) }
  const discover = async () => connected
  for (const overrides of [{repo:'demo/other'},{feedProvider:''},{feedProvider:'github'},{feedProvider:'../other'}]) {
    await assert.rejects(readObservations({...config,...overrides},{discover,fetchImpl}),{code:'CONFIG'})
  }
  for (const found of [gateway.replace('custom_api','github'),gateway+'2',gateway+'/other']) {
    await assert.rejects(readObservations(config,{
      discover:async()=>({match:'connected',connector:{gateway_base_url:found}}),fetchImpl,
    }),{code:'MISMATCH'})
  }
  assert.equal(calls,0)
  const app = await application({mode:'sprite',config,transport:{discover,fetchImpl}})
  const snap = await request(app,'/snapshot')
  assert.equal(snap.status,503)
  assert.deepEqual(await snap.json(),{error:'DENIED'})
  assert.equal(calls,1)
})

test('feed mode cannot reuse the original GitHub connection checkpoint', async () => {
  const dir = pathToFileURL(await mkdtemp(new URL('../.state-test-feed-',import.meta.url))+'/')
  try {
    const original = diskState({repo:config.repo,connectionId:config.connectionId},dir)
    await original.save({csv:csv.toString(),sha:file.sha})
    assert.equal((await original.load()).sha,file.sha)
    assert.equal(await diskState(config,dir).load(),null)
  } finally {
    await unlink(new URL('last.json',dir))
    await rmdir(dir)
  }
})
