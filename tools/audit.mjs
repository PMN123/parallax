// Independent receipt verifier. No imports from the review or filter code.
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const read=path=>readFile(new URL('../'+path,import.meta.url))
const sourceSha256=createHash('sha256').update(await read('data/nasa-4851.jpg')).digest('hex')
assert.equal(sourceSha256,'8d2e7e8d515e238deaf90e2b7fb11b2838b6e8db64f933a57540d894468148aa')
function median(v) {
  const sorted=v.toSorted((x,y)=>x-y)
  const hi=Math.floor(v.length/2)
  return v.length%2 ? sorted[hi] : (sorted[hi-1]+sorted[hi])/2
}
for(const file of ['recorded','browser-run']) {
  const r=JSON.parse(await read('evidence/'+file+'.json'))
  assert.equal(r.sourceSha256,sourceSha256)
  assert.match(r.redChannelSha256,/^[a-f0-9]{64}$/)
  assert.equal(r.samples.length,24)
  assert.equal(r.passes,8)
  const lines=r.csv.trim().split('\n')
  assert.equal(lines.length,25)
  assert.equal(lines[0],'filter,tile,v1_us,v2_us,v1_setup,v2_setup,quality,order')
  if(file==='recorded') assert.equal(r.csv,(await read('data/recorded.csv')).toString())
  const bySize={3:[],7:[],15:[]}
  let equal=0
  for (const [i,s] of r.samples.entries()) {
    const t=Math.floor(i/3)
    assert.equal(s.x,256*(t%4))
    assert.equal(s.y,256*Math.floor(t/4))
    assert.equal(s.width,[3,7,15][i%3])
    assert.equal(s.order,t%2?'BA':'AB')
    assert.equal(s.expected,3*256*256)
    assert.equal(s.matched,s.expected)
    equal+=s.matched
    for(const batch of [s.a,s.b]) {
      assert.equal(batch.length,3)
      assert.ok(batch.every(x=>Number.isInteger(x)&&x>0&&x<=600000))
    }
    const a=median(s.a), b=median(s.b)
    assert.equal(lines[i+1],[s.width+'px','tile-'+(t+1),a,b,'R1','R1','pass',s.order].join(','))
    bySize[s.width].push(100*(1-b/a))
  }
  const scores=Object.values(bySize).map(median)
  const pooled=median(Object.values(bySize).flat())
  console.log(file, '· matched values',equal,'· pairs',r.samples.length)
  console.log('3px, 7px, 15px, pooled (% saved):', [...scores,pooled].map(n=>n.toFixed(4)).join(', '))
  console.log('50% target:',scores.every(n=>n>=50)?'Supported':'Revise')
}
