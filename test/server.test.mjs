import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mkdtemp,unlink,rmdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {application, makeFeed, refreshSeconds,diskState} from '../server.mjs'
import {evaluate} from '../src/agent.mjs'
import {page,tourPage} from '../src/page.mjs'
const csv=readFileSync(new URL('../data/demo.csv',import.meta.url),'utf8')
const sha=createHash('sha1').update('blob '+Buffer.byteLength(csv)+'\0').update(csv).digest('hex')
const config={repo:'sky/demo',connectionId:'abc'}
const discover=async()=>({match:'connected',connector:{gateway_base_url:'http://sprite.internal/v1/gateway/github/abc'}})
const data={path:'data/observations.csv',type:'file',sha,encoding:'base64',size:Buffer.byteLength(csv),content:Buffer.from(csv).toString('base64')}

// Exercise the server routing function without binding a socket. Real HTTP is
// covered separately by tools/browser.cjs.
function request(app,url,method='GET') {
  const res={
    setHeader(){},writeHead(status){this.status=status;return this},end(body){this.body=body},
  }
  app.emit('request',{method,url},res)
  return res
}
test('the portable demo is deterministic, current and the same page served over HTTP',async()=>{
  const app=await application()
  const portable=readFileSync(new URL('../Parallax.html',import.meta.url),'utf8')
  assert.equal(await page(),portable)
  assert.equal(request(app,'/').body,portable)
  assert.equal(request(app,'/snapshot').status,404)
  assert.equal(request(app,'/healthz').status,200)
  assert.equal(request(app,'/data/observations.csv').status,404)
  assert.equal(request(app,'/','POST').status,405)
})
test('the tour player matches the video cues and both timed caption formats agree',async()=>{
  const player=await tourPage()
  const text=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
  assert.equal(player,text('index.html'))
  assert.equal(player.split('aria-controls="film"').length-1,12)
  assert.equal(text('evidence/walkthrough.vtt').replace(/^WEBVTT\n\n/,'').replaceAll('.000',',000'),text('evidence/walkthrough.srt'))
})
test('injected gateway response travels through the app and produces the expected review',async()=>{
  let calls=0
  const app=await application({mode:'sprite',config,transport:{discover,fetchImpl:async()=>{
    calls++
    return Response.json(data)
  }}})
  const info=JSON.parse(request(app,'/snapshot').body)
  assert.equal(info.current.sha,sha)
  assert.equal(evaluate(info.current.csv).status,'Revise')
  assert.equal(request(app,'/snapshot?repo=other').status,404)
  assert.equal(request(app,'/snapshot').status,200)
  assert.equal(request(app,'/healthz').status,200)
  assert.match(request(app,'/review').body,/GitHub blob/)
  assert.equal(calls,1)
  assert.doesNotMatch(request(app,'/').body,/Lyra,lake,10000|sprite\.internal|sky\/demo/)
})
test('connector denial or invalid CSV never presents demo data',async()=>{
  for(const [status,err] of [[403,'DENIED'],[429,'RATE_LIMIT'],[503,'UPSTREAM']]){
    const app=await application({mode:'sprite',config,transport:{discover,fetchImpl:async()=>new Response('ignored',{status})}})
    const snap=request(app,'/snapshot')
    assert.equal(snap.status,503)
    assert.equal(request(app,'/healthz').status,503)
    assert.equal(request(app,'/review').status,503)
    assert.equal(request(app,'/lab').status,404)
    assert.deepEqual(JSON.parse(snap.body),{error:err})
  }
  const app=await application({mode:'watch',readLocal:async()=>({csv:'malformed'})})
  assert.deepEqual(JSON.parse(request(app,'/snapshot').body),{error:'INVALID_DATA'})
})

test('Sprite refresh is off by default and bounds are enforced',()=>{
  assert.equal(refreshSeconds(),0)
  for (const n of ['60','3600','129']) assert.equal(refreshSeconds(n),Number(n))
  for (const invalid of ['','1','-1','3599.9','0030','3601','NaN','1e2']) assert.throws(()=>refreshSeconds(invalid))
})

test('restart needs a fresh successful read before it can use prior state', async()=>{
  const old=csv.split('\n').slice(0,10).join('\n')
  let available=false,loaded=0,writes=0
  const feed=makeFeed(async()=>{
    if(!available) throw Object.assign(Error(),{code:'DENIED'})
    return {csv,sha}
  },{load:async()=>{loaded++;return {csv:old}},save:async row=>{writes++;assert.equal(row.csv,csv)}})
  await feed.refresh()
  assert.equal(loaded,0)
  assert.deepEqual(feed.snapshot(),{error:'DENIED'})
  available=true
  await feed.refresh()
  assert.equal(feed.snapshot().previous.csv,old)
  await feed.refresh()
  assert.equal(writes,1)
  available=false
  await feed.refresh()
  assert.deepEqual(feed.snapshot(),{error:'DENIED'})
})

test('on-disk restart recovers a verified comparison without crossing account boundaries',async()=>{
  const path=await mkdtemp(new URL('../.state-test-',import.meta.url))
  const dir=pathToFileURL(path+'/')
  try {
    const state=diskState(config,dir)
    const old=csv.split('\n').slice(0,10).join('\n')
    const oldId=createHash('sha1').update('blob '+Buffer.byteLength(old)+'\0').update(old).digest('hex')
    await state.save({csv:old,sha:oldId})
    assert.equal((await state.load()).csv,old)
    assert.equal(await diskState({...config,connectionId:'other'},dir).load(),null)
    const denied=await application({mode:'sprite',config,state,transport:{discover,fetchImpl:async()=>new Response('',{status:403})}})
    assert.equal(request(denied,'/review').status,503)
    assert.equal(request(denied,'/snapshot').status,503)
    const restored=await application({mode:'sprite',config,state,transport:{discover,fetchImpl:async()=>Response.json(data)}})
    assert.match(request(restored,'/review').body,/Previous verdict under this policy: Supported/)
    assert.equal((await state.load()).sha,sha)
    await state.save({csv:old,sha})
    await assert.rejects(state.load(),/integrity/)
  } finally {
    await unlink(new URL('last.json',dir))
    await rmdir(dir)
  }
})

test('public benchmark passes through the real adapter logic into a server review',async()=>{
  const raw=readFileSync(new URL('../data/recorded.csv',import.meta.url))
  const blob=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex')
  const file={...data,sha:blob,content:raw.toString('base64'),size:raw.length}
  const app=await application({mode:'sprite',config,transport:{discover,fetchImpl:async()=>Response.json(file)}})
  const result=request(app,'/review')
  assert.equal(result.status,200)
  assert.equal(request(app,'/lab').status,200)
  assert.ok(result.body.includes(blob))
  assert.match(result.body,/Revise/)
  assert.match(result.body,/30.44%/)
  assert.match(result.body,/59.08%/)
})
test('watch deduplicates unchanged files and recovers without displaying stale evidence',async()=>{
  const initial=csv.split('\n').slice(0,10).join('\n')
  let input=initial
  const feed=makeFeed(async()=>({csv:input}))
  await feed.refresh()
  await feed.refresh()
  assert.equal(feed.snapshot().previous,null)
  input='invalid'
  await feed.refresh()
  assert.deepEqual(feed.snapshot(),{error:'INVALID_DATA'})
  input=csv
  await feed.refresh()
  assert.equal(feed.snapshot().previous.csv,initial)
  assert.equal(feed.snapshot().current.csv,csv)
})
test('overlapping refreshes do not start a second read',async()=>{
  let finish,reads=0
  const feed=makeFeed(()=>new Promise(resolve=>{reads++;finish=resolve}))
  const refresh=feed.refresh()
  await feed.refresh()
  assert.equal(reads,1)
  finish({csv})
  await refresh
  assert.equal(feed.snapshot().current.csv,csv)
})
