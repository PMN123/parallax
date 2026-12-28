import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {direct,sliding,runBench} from '../src/bench.mjs'
import {evaluate,percent,FILTERS,report} from '../src/agent.mjs'

const recorded=readFileSync(new URL('../data/recorded.csv',import.meta.url),'utf8')
const policy={target:50,minimum:3,cameras:FILTERS}

test('both filters equal an independent two-dimensional sum, including clipped edges',()=>{
  const n=19
  for(const r of [1,3,7]) for(const pattern of [i=>i%256,i=>i===0?255:0,()=>255,()=>0]) {
    const pixels=Uint8Array.from({length:n*n},(_,i)=>pattern(i))
    const expected=Uint32Array.from({length:n*n},(_,i)=>{
      let total=0
      for(let j=0;j<pixels.length;j++) {
        if (Math.abs(i%n-j%n)<=r && Math.abs(Math.floor(i/n)-Math.floor(j/n))<=r) total+=pixels[j]
      }
      return total
    })
    assert.deepEqual(direct(pixels,n,r),expected)
    assert.deepEqual(sliding(pixels,n,r),expected)
  }
})

test('recorded input misses on 3px despite pooled support, scoped result is different',()=>{
  const r=evaluate(recorded,policy)
  assert.deepEqual(evaluate(recorded).policy,policy)
  assert.equal(r.status,'Revise')
  assert.match(r.wording,/at least 50% over direct sums at 7px and 15px/)
  assert.match(r.wording,/At 3px, the median was 30.44% less time/)
  assert.match(evaluate(recorded,{...policy,cameras:['7px','15px']}).headline,/selected filter size/)
  assert.equal(r.pooled.count,24)
  assert.deepEqual([...r.groups,r.pooled].map(g=>percent(g.ratio)),['30.44%','59.08%','79.81%','59.08%'])
  assert.equal(evaluate(recorded,{...policy,cameras:['7px','15px']}).status,'Supported')
  assert.match(report(r,'Recorded run'),/v1 µs/)
  assert.throws(()=>evaluate(recorded,{...policy,cameras:['Lyra']}))
  assert.throws(()=>evaluate(recorded.replace('3px','Lyra'),policy))
})

test('a failed pixel check blocks speed wording even when timing coverage is sufficient',()=>{
  const r=evaluate(recorded.replace('pass','fail'),{...policy,target:1})
  assert.equal(r.status,'Hold')
  assert.match(r.why,/Line 2/)
  assert.match(r.wording,/No filter speed claim/)
})

test('benchmark rejects a wrong buffer and an unusable timer',async()=>{
  await assert.rejects(runBench(new Uint8Array(4)),/Invalid star map/)
  await assert.rejects(runBench(new Uint8Array(1024*512),()=>{},()=>0),/Timer resolution/)
  await assert.rejects(runBench(new Uint8Array(1024*512),()=>{},()=>NaN),/Timer resolution/)
})

test('windows larger than the tile clip on both axes',()=>{
  for (const n of [1,2,3]) {
    const pixels = Uint8Array.from({length:n*n},(_,i)=>i+1)
    const expected = new Uint32Array(n*n).fill(n*n*(n*n+1)/2)
    assert.deepEqual(direct(pixels,n,7),expected)
    assert.deepEqual(sliding(pixels,n,7),expected)
  }
})
