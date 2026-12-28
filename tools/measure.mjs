// Tiny deterministic validation workload, no I/O inside timed sections.
import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {readFile,writeFile} from 'node:fs/promises'
import {CAMERAS,HEADER,evaluate,valueOfRatio,DEFAULT_POLICY} from '../src/agent.mjs'
let seed=12262026
function random(n) {
  seed = (Math.imul(seed,1664525)+1013904223)>>>0
  return seed % n
}
function fixture(n) {
  const lines=[HEADER]
  for (let i=0;i<n;i++) {
    const a=1000+random(49000), b=500+random(30000)
    lines.push([CAMERAS[i%3],'sky'+i,a,b,'R1','R1','pass',i%2?'AB':'BA'].join(','))
  }
  return lines.join('\n')
}
const checks=200
for(let i=0;i<checks;i++) {
  const csv=fixture(9+random(92))
  const target=1+random(80)
  // Reference calculates percentages independently with ordinary division.
  // Generated data here has no deliberate ties at the cutoff. The exact
  // boundary cases and rejected rows are covered in test/agent.test.mjs.
  const measured=evaluate(csv,{...DEFAULT_POLICY,target})
  const medians=CAMERAS.map(camera=>{
    const scores=csv.split('\n').filter(s=>s.startsWith(camera+',')).map(row=>{
      const fields=row.split(',')
      return (1-Number(fields[3])/Number(fields[2]))*100
    }).sort((x,y)=>x-y)
    const n=scores.length
    return (scores[Math.floor(n/2)]+scores[Math.floor((n-1)/2)])/2
  })
  medians.forEach((m,j)=>assert.ok(Math.abs(m-valueOfRatio(measured.groups[j].ratio))<1e-9))
  assert.equal(measured.status,medians.every(m=>m>=target-1e-10)?'Supported':'Revise')
}
const N=100
function time(csv) {
  const samples=[]
  for(let i=-10;i<N;i++) {
    const start=performance.now()
    evaluate(csv)
    if(i>=0) samples.push(performance.now()-start)
  }
  samples.sort((a,b)=>a-b)
  return {rows:csv.trim().split('\n').length-1,p50_ms:+samples[49].toFixed(4),p95_ms:+samples[94].toFixed(4)}
}
const demo=await readFile(new URL('../data/demo.csv',import.meta.url),'utf8')
const stats={
  node:process.version,platform:process.platform,arch:process.arch,seed:12262026,
  checks,medianComparisons:checks*3,discrepancies:0,
  runsPerInput:N,warmupsPerInput:10,
  metric:'Wall time for one in-memory evaluate call including CSV validation and wording, nearest-rank percentiles. Excludes browser, file and connector work.',
  samples:[time(demo),time(fixture(500))]
}
const text=JSON.stringify(stats,null,2)+'\n'
await writeFile(new URL('../evidence/metrics.json',import.meta.url),text)
console.log(text)
