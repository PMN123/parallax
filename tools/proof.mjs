// Read only the service on this computer. A passing receipt is a consistency
// check, never attestation of where or how the service was started.
import http from 'node:http'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual} from 'node:util'
import {gitBlob} from '../gateway.mjs'
import {compare,evaluate,report} from '../src/agent.mjs'
import {watchClaims} from '../src/watchlist.mjs'

const full=readFileSync(new URL('../data/recorded.csv',import.meta.url),'utf8')
const first=readFileSync(new URL('../data/first-nine.csv',import.meta.url),'utf8')
if (first!==full.split('\n').slice(0,10).join('\n')+'\n') throw Error('Unexpected first batch')
export const samples={first,full}
const known=new Map([[first,'055a40d05e33969fa350347c7600bc0adb0b1f93'],[full,'96c62642e06202a2dc88b58011300e9540489a23']])

function requireCheck(ok,label) {
  if (!ok) throw Error(label)
}

function localGet(path) {
  return new Promise((resolve,reject)=>{
    const signal=AbortSignal.timeout(4000)
    const req=http.get({host:'127.0.0.1',port:8080,path,agent:false,signal},res=>{
      let size=0
      const chunks=[]
      res.on('data',buf=>{
        size+=buf.length
        if (size>512*1024) res.destroy(Error('oversize'))
        else chunks.push(buf)
      })
      res.on('end',()=>resolve({status:res.statusCode,body:Buffer.concat(chunks).toString()}))
      res.on('error',reject)
    })
    req.on('error',reject)
  })
}

function utc(s) {
  const value=Date.parse(s)
  requireCheck(Number.isFinite(value) && new Date(value).toISOString()===s,'expected ISO UTC time')
  return value
}

const modes=['first','full','denied','restored']
export async function verifyService(get,expected,after) {
  requireCheck(modes.includes(expected),'unknown check')
  const denied=expected==='denied'
  const status=denied?503:200
  const read=async path=>{
    const r=await get(path)
    requireCheck(r.status===status,'HTTP status')
    return r.body
  }
  const health=JSON.parse(await read('/healthz'))
  requireCheck(isDeepStrictEqual(health,{mode:'sprite',ready:!denied,checkedAt:health.checkedAt,
    ...(denied?{error:health.error}:{})}),'service mode or readiness')
  const timestamp=utc(health.checkedAt)
  const age=Date.now()-timestamp
  requireCheck(age>=-1000 && age<=300000,'stale service')
  if (after!==undefined) requireCheck(timestamp>utc(after),'no newer completed read')
  const snap=JSON.parse(await read('/snapshot'))
  const summary=JSON.parse(await read('/claims'))
  const review=await read('/review')
  const receipt={mode:'sprite',checkedAt:health.checkedAt,status}
  if (denied) {
    requireCheck(['RESTRICTED','DENIED'].includes(health.error),'unrelated outage')
    for (const obj of [snap,summary,JSON.parse(review)]) {
      requireCheck(isDeepStrictEqual(obj,{error:health.error}),'unexpected failure response')
    }
    requireCheck((await get('/lab')).status===404,'lab accessible during denial')
    return {...receipt,error:health.error,evidenceWithheld:true}
  }
  const staged=expected==='restored'
  const csv=staged?full:samples[expected]
  const sha=known.get(csv)
  const prior=staged?{csv:first,sha:known.get(first)}:null
  requireCheck(gitBlob(csv)===sha && (!staged || gitBlob(first)===prior.sha),'unexpected input')
  requireCheck(isDeepStrictEqual(snap,{current:{csv,sha},previous:prior,claims:snap.claims,
    checkedAt:health.checkedAt}),'read or prior evidence mismatch')
  const result=evaluate(csv)
  const delta=prior?compare(evaluate(prior.csv),result):null
  requireCheck(review===report(result,'GitHub blob '+sha,delta),'review disagreement')
  const claims=watchClaims(csv,prior?.csv)
  requireCheck(isDeepStrictEqual(claims.map(c=>c.withdrawn),[false,false,staged]),'expected withdrawal missing')
  requireCheck(isDeepStrictEqual(snap.claims,claims) &&
    isDeepStrictEqual(summary,{checkedAt:health.checkedAt,blob:sha,priorBlob:prior?.sha??null,claims}),
    'watchlist disagreement')
  return {...receipt,blob:sha,priorBlob:prior?.sha??null,pairs:result.pooled.count,verdict:result.status,
    rules:claims.length,withdrawn:claims.filter(c=>c.withdrawn).length}
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const args=process.argv.slice(2)
  if (!modes.includes(args[0]) || args.length>2 || (['denied','restored'].includes(args[0]) && !args[1])) {
    console.error('Usage: node tools/proof.mjs first|full|denied|restored [previous-checkedAt-ISO-UTC, required for denied/restored]')
    process.exitCode=2
  } else {
    try {
      console.log(JSON.stringify(await verifyService(localGet,...args)))
    } catch {
      // Never dump untrusted server bodies, exception details or operator input.
      console.error('FAIL · check the private service, fresh UTC read, expected file and access state.')
      process.exitCode=1
    }
  }
}
