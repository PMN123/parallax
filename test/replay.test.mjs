import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,mkdtemp,rm,readdir,symlink,lstat,writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {application,diskState,makeFeed} from '../server.mjs'
import {discoverGitHub,gitBlob} from '../gateway.mjs'
import {runReplay,invoke} from '../tools/replay.mjs'
import {samples,verifyService} from '../tools/proof.mjs'
import {rulesFrom,watchClaims} from '../src/watchlist.mjs'

const {first,full}=samples
const config={repo:'example/benchmark',connectionId:'conn_demo'}
const base='http://sprite.internal/v1/gateway/github/conn_demo'
const discover=async()=>({match:'connected',connector:{gateway_base_url:base}})
const row=csv=>({csv,sha:gitBlob(csv)})
const file=csv=>Response.json({type:'file',encoding:'base64',path:'data/observations.csv',
  size:Buffer.byteLength(csv),sha:gitBlob(csv),content:Buffer.from(csv).toString('base64')})

async function service(csv,{before=null,status=200,find=discover}={}) {
  const state={load:async()=>before,save:async()=>{}}
  const fetchImpl=async()=>status===200?file(csv):new Response('untrusted',{status})
  const app=await application({mode:'sprite',config,transport:{discover:find,fetchImpl},state})
  return path=>invoke(app,path)
}
function tamper(get,path,transform) {
  return url=>{
    const r=get(url)
    if(url===path) r.body=JSON.stringify(transform(JSON.parse(r.body)))
    return r
  }
}
async function isolated(work) {
  const folder=await mkdtemp(new URL('../.state-test-storage-',import.meta.url))
  const dir=pathToFileURL(folder+'/')
  try {await work(dir)} finally {await rm(dir,{recursive:true,force:true})}
}

test('offline replay invokes the production adapter and routes and matches the portable receipt',async()=>{
  const pinned=JSON.parse(await readFile(new URL('../evidence/replay.json',import.meta.url)))
  assert.deepEqual(await runReplay(),pinned)
  assert.equal(pinned.gets,4)
  assert.equal(pinned.discovery,4)
  assert.deepEqual(pinned.steps.map(s=>s.status),[200,503,200,200])
})
test('discovery command is bounded and injected transport cannot accidentally fall back to live I/O',async()=>{
  const result=await discoverGitHub(async (program,args,options)=>{
    assert.equal(program,'sprite-env')
    assert.deepEqual(args,['connectors','find','github'])
    assert.equal(options.maxBuffer,65536)
    assert.equal(options.timeout,3000)
    assert.deepEqual(Object.keys(options.env),['PATH'])
    return {stdout:JSON.stringify({match:'restricted'})}
  })
  assert.deepEqual(result,{match:'restricted'})
  await assert.rejects(discoverGitHub(async()=>({stdout:'bad json'})))
  for (const transport of [{discover},{fetchImpl:async()=>file(first)},{}])
    await assert.rejects(application({mode:'sprite',config,transport}),/both offline/)
})
test('server rules reject ambiguous local settings and preserve each scope',()=>{
  const a={name:'Original',widths:['7px','15px'],target:50,minimum:3}
  assert.equal(rulesFrom([a])[0].policy.cameras.length,2)
  for (const bad of [null,[],[null],[a,a],[a,{...a,name:'original'}],[{...a,target:'50'}],
    [{...a,widths:['Lyra']}],[{...a,widths:['7px','7px']}],[{...a,name:'<script>'}],
    [{...a,extra:true}],Array(13).fill(a)]) assert.throws(()=>rulesFrom(bad))
  assert.deepEqual(watchClaims(full,first).map(x=>[x.verdict,x.withdrawn]),
    [['Revise',false],['Supported',false],['Revise',true]])
  assert.deepEqual(watchClaims(full,first)[2].lines,[2,5,8,11,14,17,20,23])
  const wrong=watchClaims(full.replace('pass','fail'),first)
  assert.equal(wrong[2].verdict,'Hold')
  assert.equal(wrong[2].withdrawn,true)
  assert.equal(wrong[1].verdict,'Supported')
})
test('fresh proof distinguishes a lone snapshot from a preserved transition',async()=>{
  const alone=await service(full)
  const one=await verifyService(alone,'full')
  assert.equal(one.withdrawn,0)
  await assert.rejects(verifyService(alone,'restored'))
  await assert.rejects(verifyService(alone,'full',one.checkedAt))
  await assert.rejects(verifyService(alone,'full','invalid'))
  const renewed=await service(full,{before:row(first)})
  const receipt=await verifyService(renewed,'restored',new Date(Date.now()-20000).toISOString())
  assert.equal(receipt.priorBlob,gitBlob(first))
  assert.equal(receipt.withdrawn,1)
  await assert.rejects(verifyService(renewed,'full'))
  await assert.rejects(verifyService(await service(first,{before:row(full)}),'first'))
  const local=await application({mode:'watch',readLocal:async()=>({csv:full})})
  await assert.rejects(verifyService(url=>invoke(local,url),'full'))
})
test('proof rejects stale, mismatched and unexpected public data',async()=>{
  const get=await service(full)
  for(const [path,edit] of [
    ['/healthz',s=>({...s,error:'AUTH'})],
    ['/healthz',s=>({...s,checkedAt:new Date(Date.now()-600000).toISOString()})],
    ['/healthz',s=>({...s,checkedAt:new Date(Date.now()+600000).toISOString()})],
    ['/snapshot',s=>({...s,extra:'private'})],
    ['/snapshot',s=>({...s,current:{...s.current,secret:true}})],
    ['/snapshot',s=>({...s,checkedAt:'changed'})],
    ['/claims',s=>({...s,claims:[]})],
  ]) await assert.rejects(verifyService(tamper(get,path,edit),'full'))
  await assert.rejects(verifyService(path=>path==='/review'?{status:200,body:'unrelated'}:get(path),'full'))
})
test('only a restricted match or explicit 403 counts as a denial signal',async()=>{
  for(const opts of [{status:403},{find:async()=>({match:'restricted'})}]) {
    const get=await service(full,opts)
    assert.equal((await verifyService(get,'denied')).evidenceWithheld,true)
    for(const path of ['/healthz','/snapshot','/claims','/review']){
      const changed=tamper(get,path,s=>({...s,stale:full}))
      await assert.rejects(verifyService(changed,'denied'))
    }
  }
  for (const opts of [{status:401},{status:404},{status:429},{status:500},
    {find:async()=>({match:'none'})},{find:async()=>({match:'unknown'})}]) {
    const get=await service(full,opts)
    await assert.rejects(verifyService(get,'denied'))
  }
})
test('failed storage is not published and an identical retry still commits',async()=>{
  let refuse=true, count=0
  const state={load:async()=>row(first),save:async()=>{
    count++
    if (refuse) throw Object.assign(Error('untrusted'),{code:'CHECKPOINT'})
  }}
  const feed=makeFeed(async()=>row(full),state)
  await feed.refresh()
  assert.deepEqual(feed.snapshot(),{error:'CHECKPOINT'})
  assert.equal(feed.review(),null)
  refuse=false
  await feed.refresh()
  assert.equal(feed.snapshot().claims[2].withdrawn,true)
  assert.equal(count,2)
  await feed.refresh()
  assert.equal(count,2)
})
test('malformed, oversized or linked state never becomes a comparison',async()=>isolated(async dir=>{
  const state=diskState(config,dir)
  const checkpoint=new URL('last.json',dir)
  await state.save({...row(full),previous:row(first)})
  assert.equal((await lstat(checkpoint)).mode & 0o077,0)
  const previous=(await state.load()).previous
  assert.deepEqual(previous,row(first))
  await state.save({...row(full),previous:{csv:first,sha:gitBlob(full)}})
  await assert.rejects(state.load(),{code:'CHECKPOINT'})
  for (const data of ['{}','broken','a'.repeat(300001)]) {
    await writeFile(checkpoint,data)
    await assert.rejects(state.load(),{code:'CHECKPOINT'})
  }
  await rm(checkpoint)
  await symlink('absent',checkpoint)
  await assert.rejects(state.load(),{code:'CHECKPOINT'})
  const link=new URL('alias',dir)
  await symlink('.',link)
  const linked=diskState(config,new URL('alias/',dir))
  await assert.rejects(linked.load(),{code:'CHECKPOINT'})
  await assert.rejects(linked.save(row(full)),{code:'CHECKPOINT'})
  assert.deepEqual((await readdir(dir)).sort(),['alias','last.json'])
}))
test('late malformed data does not overwrite the last verified revision',async()=>isolated(async dir=>{
  let input=first
  const state=diskState(config,dir)
  const feed=makeFeed(async()=>row(input),state)
  await feed.refresh()
  input='failure'
  await feed.refresh()
  assert.deepEqual(feed.snapshot(),{error:'INVALID_DATA'})
  assert.equal((await state.load()).sha,gitBlob(first))
  input=full
  await feed.refresh()
  assert.equal(feed.snapshot().claims[2].withdrawn,true)
  assert.equal((await state.load()).previous.sha,gitBlob(first))
}))
