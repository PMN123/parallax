// In-process rehearsal. Never invoke sprite-env, fetch a URL or bind a port.
// Each stage constructs a new service over the same disposable checkpoint.
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {application,diskState} from '../server.mjs'
import {discoverGitHub,gitBlob} from '../gateway.mjs'
import {samples,verifyService} from './proof.mjs'

const config={repo:'offline/experiment',connectionId:'conn_offline'}
const base='http://sprite.internal/v1/gateway/github/conn_offline'
const path='data/observations.csv'

export function invoke(app,url) {
  const response={setHeader(){},writeHead(code){this.status=code;return this},end(text=''){this.body=text}}
  app.emit('request',{url,method:'GET'},response)
  return {status:response.status,body:response.body}
}

export async function runReplay() {
  const work=await mkdtemp(new URL('../.state-test-replay-',import.meta.url))
  const dir=pathToFileURL(work+'/')
  let discovery=0,gets=0
  const steps=[]
  const state=diskState(config,dir)
  async function stage(event,expected) {
    const transport={
      discover:()=>discoverGitHub(async (program,args,options)=>{
        discovery++
        assert.equal(program,'sprite-env')
        assert.deepEqual(args,['connectors','find','github'])
        assert.deepEqual(Object.keys(options.env),['PATH'])
        return {stdout:JSON.stringify({match:'connected',connector:{gateway_base_url:base}})}
      }),
      fetchImpl:async (url,options)=>{
        gets++
        assert.equal(url,base+'/repos/'+config.repo+'/contents/'+path)
        assert.equal(options.method,'GET')
        assert.equal(options.credentials,'omit')
        assert.equal(options.redirect,'manual')
        assert.equal(new Headers(options.headers).has('authorization'),false)
        if (expected==='denied') return new Response('Body must stay private',{status:403})
        const csv=samples[expected]
        return Response.json({type:'file',path,encoding:'base64',size:Buffer.byteLength(csv),
          sha:gitBlob(csv),content:Buffer.from(csv).toString('base64').replace(/.{60}/g,'$&\n')})
      },
    }
    const app=await application({mode:'sprite',config,transport,state})
    const get=url=>invoke(app,url)
    const verified=await verifyService(get,expected==='full'?'restored':expected)
    assert.equal(get('/snapshot?refresh=1').status,404)
    assert.equal(get('/.parallax/last.json').status,404)
    assert.equal(discovery,steps.length+1)
    assert.equal(gets,steps.length+1)
    const saved=await state.load()
    assert.equal(saved.sha,gitBlob(expected==='full'?samples.full:samples.first))
    if (expected==='denied') {
      steps.push({event,status:verified.status,error:verified.error,evidenceWithheld:verified.evidenceWithheld})
      return
    }
    const {claims,blob,priorBlob}=JSON.parse(get('/claims').body)
    steps.push({event,status:verified.status,blob,priorBlob,pairs:verified.pairs,claims})
  }
  try {
    await stage('First read','first')
    await stage('Access denied','denied')
    await stage('Access restored','full')
    await stage('Same file after restart','full')
    const [early,denial,late,again]=steps
    assert.equal(early.claims[2].verdict,'Supported')
    assert.equal(early.claims[2].median,'32.47%')
    assert.equal(denial.evidenceWithheld,true)
    assert.equal(late.priorBlob,early.blob)
    assert.deepEqual(late.claims.map(c=>c.withdrawn),[false,false,true])
    assert.equal(late.claims[2].median,'30.44%')
    assert.equal(late.claims[2].pooled,'59.08%')
    assert.deepEqual(again.claims,late.claims)
    assert.equal(again.priorBlob,early.blob)
    return {kind:'Offline rehearsal with injected Sprites discovery and GitHub responses',discovery,gets,steps}
  } finally {
    await rm(dir,{recursive:true,force:true})
  }
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const args=process.argv.slice(2)
  if (args.length>1 || (args.length && args[0]!=='--json')) throw Error('Usage: node tools/replay.mjs [--json]')
  const result=await runReplay()
  if (args.length) console.log(JSON.stringify(result,null,2))
  else {
    const pinned=JSON.parse(await readFile(new URL('../evidence/replay.json',import.meta.url)))
    assert.deepEqual(result,pinned)
    console.log(result.kind)
    for (const step of result.steps) {
      const detail=step.error?'DENIED · no CSV, claims or report':
        [step.pairs+' pairs',step.blob.slice(0,10),'3px '+step.claims[2].median,'32% check '+step.claims[2].verdict,
          step.claims[2].withdrawn?'support withdrawn':'initial review'].join(' · ')
      console.log(step.status,step.event,'·',detail)
    }
    console.log('PASS · 4 injected GETs, zero real gateway calls. Restart kept both revisions. Receipt matches.')
  }
}
