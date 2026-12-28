import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {CAMERAS, HEADER, DEFAULT_POLICY, evaluate, parseCSV, percent, compare, report, revisit} from '../src/agent.mjs'

const full = readFileSync(new URL('../data/demo.csv',import.meta.url),'utf8')
const start = full.split('\n').slice(0,10).join('\n')
const first = evaluate(start)
const second = evaluate(full)
const only = {...DEFAULT_POLICY,cameras:['Lyra']}
const rows = (pairs) => [HEADER,...pairs.map(([a,b],i)=>'Lyra,sky'+i+','+a+','+b+',R1,R1,pass,AB')].join('\n')

test('the same goal flips despite a passing pooled median',()=>{
  assert.equal(first.status,'Supported')
  assert.equal(second.status,'Revise')
  assert.equal(second.pooled.count,13)
  assert.equal(percent(second.pooled.ratio),'36%')
  assert.deepEqual(compare(first,second).changes,[{name:'Cygnus',from:'35%',to:'−5%',flipped:true}])
  assert.match(second.next,/v2 first/)
  assert.match(second.wording,/5% longer on Cygnus/)
  assert.deepEqual(second.rows.slice(-3).map(r=>r.reason),['Duplicate of line 2','Setup mismatch','Quality failed'])
  assert.match(report(second,'Fixture'),/\| Cygnus \| 7 \| −5% \| 8, 9, 10, 11, 12, 13, 14/)
})

test('coverage is mandatory, including a camera with no rows',()=>{
  const thin=evaluate(start.split('\n').slice(0,7).join('\n'))
  assert.equal(thin.status,'Hold')
  assert.equal(thin.focus.name,'Cygnus')
  assert.equal(thin.focus.ratio,null)
  assert.match(thin.next,/3 more/)
  assert.equal(evaluate(start,{...DEFAULT_POLICY,minimum:4}).status,'Hold')
  const empty=evaluate(start.replaceAll('pass','fail'))
  assert.equal(empty.status,'Hold')
  assert.equal(empty.pooled.count,0)
  assert.match(empty.wording,/need more pairs/)
})

test('notebook remembers the original scope even when the active view is narrower',()=>{
  const note={stream:'demo',stage:1,csv:start,policy:DEFAULT_POLICY}
  assert.equal(evaluate(full,only).status,'Supported')
  const revision=revisit(note,full,'demo',2)
  assert.equal(revision.alert,true)
  assert.equal(revision.delta.to,'Revise')
  assert.match(revision.wording,/Cygnus/)
  assert.equal(revisit(note,full,'other',2),null)
  assert.equal(revisit({...note,stage:2},full,'demo',1),null)
  assert.equal(revisit(note,start,'demo',1),null)
  assert.equal(revisit(note,start.replace('pass','fail'),'demo',2).delta.to,'Hold')
})

test('one proven miss outweighs incomplete coverage, but the next run covers the gap',()=>{
  const result=evaluate(full,{...DEFAULT_POLICY,minimum:4})
  assert.equal(result.status,'Revise')
  assert.match(result.why,/incomplete/)
  assert.match(result.next,/1 more distinct Lyra/)
})

test('the policy is explicit, scope cannot silently collapse',()=>{
  const narrower=evaluate(full,{...DEFAULT_POLICY,cameras:['Vega','Lyra']})
  assert.equal(narrower.status,'Supported')
  assert.equal(narrower.pooled.count,6)
  assert.equal(narrower.outside,8)
  assert.deepEqual(narrower.policy.cameras,['Lyra','Vega'])
  assert.throws(()=>compare(first,narrower))
  for (const bad of [{target:0},{minimum:2},{cameras:[]},{cameras:['Lyra','Lyra']},{cameras:['Other']}])
    assert.throws(()=>evaluate(full,{...DEFAULT_POLICY,...bad}))
})

test('threshold is inclusive and evaluated without presentation rounding',()=>{
  for (const [b,expected,text] of [[70000,'Supported','30%'],[70040,'Revise','29.96%'],[70001,'Revise','<30%'],[69999,'Supported','>30%']]) {
    const r=evaluate(rows([[100000,b],[100000,b],[100000,b]]),only)
    assert.equal(r.status,expected)
    assert.equal(percent(r.pooled.ratio),text)
  }
  const even=evaluate(rows([[600000,540000],[200000,150000],[10000,6500],[1000,500]]),only)
  assert.equal(percent(even.pooled.ratio),'30%')
  assert.equal(even.status,'Supported')
})

test('repetition cannot boost coverage and conflicting edits quarantine every copy',()=>{
  const dup=evaluate(start+'\n'+start.split('\n').slice(1).join('\n'))
  assert.equal(dup.excluded,9)
  assert.deepEqual(compare(first,dup).changes,[])
  const conflict=start+'\n'+start.split('\n')[1].replace('5200','5300')
  const bad=evaluate(conflict)
  assert.equal(bad.excluded,2)
  assert.equal(bad.status,'Hold')
  assert.equal(bad.rows[0].reason,'Conflicting pair')
  assert.equal(evaluate(conflict.split('\n').reverse().slice(0,-1).reduce((s,row)=>s+'\n'+row,HEADER)).pooled.count,8)
})

test('same setup across versions still must be R1',()=>{
  assert.equal(evaluate(start.replaceAll('R1','R2')).pooled.count,0)
  assert.equal(evaluate(start.replace('pass','fail')).status,'Hold')
})

test('strict format rejects invalid data instead of cherry-picking rows',()=>{
  assert.deepEqual(parseCSV('\uFEFF'+full.replaceAll('\n','\r\n')),parseCSV(full))
  for (const bad of ['','not,csv',HEADER,start+'\n\n',start.replace('10000','0'),start.replace('10000','600001'),
    start.replace('lake','=SUM()'),start.replace('lake','<img>'),start.replace('pass','maybe'),start.replace('BA','BB'),
    'a'.repeat(65537),rows(Array(501).fill([1,1]))]) assert.throws(()=>parseCSV(bad))
})

test('camera verdicts and pooled median ignore row order',()=>{
  const lines=full.trim().split('\n').slice(1)
  for (let i=0;i<lines.length;i++) {
    lines.push(lines.shift())
    const r=evaluate([HEADER,...lines].join('\n'))
    assert.deepEqual(r.groups.map(g=>g.status),['pass','pass','miss'])
    assert.equal(percent(r.pooled.ratio),'36%')
    assert.equal(r.excluded,3)
  }
  assert.equal(CAMERAS.length,3)
})
