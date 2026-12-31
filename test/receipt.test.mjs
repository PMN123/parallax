import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gitBlob} from '../gateway.mjs'
import {evaluate} from '../src/agent.mjs'
import {watchClaims} from '../src/watchlist.mjs'
import {tourPage} from '../src/page.mjs'

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const checks=JSON.parse(read('evidence/sprite.json'))

test('published Sprite summaries agree with the checked public file and contain only receipt fields',()=>{
  const csv=read('data/recorded.csv')
  const results=evaluate(csv)
  const claims=watchClaims(csv)
  assert.equal(checks.length,3)
  let last=0
  for(const [i,check] of checks.entries()){
    const {checkedAt}=check
    assert.equal(new Date(checkedAt).toISOString(),checkedAt)
    assert.ok(checkedAt.startsWith('2026-12-31T') && Date.parse(checkedAt)>last)
    last=Date.parse(checkedAt)
    const base={mode:'sprite',checkedAt}
    assert.deepEqual(check,i===1
      ? {...base,status:503,error:'DENIED',evidenceWithheld:true}
      : {...base,status:200,blob:gitBlob(csv),priorBlob:null,pairs:results.pooled.count,
        verdict:results.status,rules:claims.length,withdrawn:claims.filter(c=>c.withdrawn).length})
  }
})

test('the tour shows the three checks in order and keeps the offline replay distinct',async()=>{
  const html=await tourPage()
  assert.deepEqual([...html.matchAll(/<time datetime="(20[^"]+)"/g)].map(m=>m[1]),checks.map(c=>c.checkedAt))
  assert.deepEqual([...html.matchAll(/<span>HTTP (\d{3}) ·/g)].map(m=>Number(m[1])),[200,503,200])
  assert.match(html,/simulated replay/)
  assert.match(html,/Report withheld/)
  assert.match(html,/href="evidence\/sprite\.json"/)
})
