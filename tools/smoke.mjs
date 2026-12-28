// Run from a fresh extraction, or from the project root. Local HTTP only.
import {spawn,spawnSync} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
const cwd=fileURLToPath(new URL('../',import.meta.url))
const env={PATH:process.env.PATH,PORT:'0',TMPDIR:process.env.TMPDIR}
const setup=spawnSync('sh',['deploy/install.sh'],{cwd,env,encoding:'utf8',timeout:45000})
assert.equal(setup.status,0,setup.stderr+setup.stdout.slice(-700))
const passed=setup.stdout.match(/# pass (\d+)/)?.[1] ?? setup.stdout.match(/pass (\d+)/)?.[1]
console.log('PASS · extracted offline preflight'+(passed?' · '+passed+' tests':''))
const guard=spawnSync('sh',['deploy/start.sh','--sprite'],{cwd,env,timeout:5000})
assert.equal(guard.status,2)
console.log('PASS · missing Sprite configuration blocked before startup')
for(const args of [[],['--watch']]) {
  const child=spawn('sh',['deploy/start.sh',...args],{cwd,env,stdio:['ignore','pipe','inherit']})
  try {
    const [line]=await Promise.race([once(child.stdout,'data',{signal:AbortSignal.timeout(5000)}),
      once(child,'exit').then(()=>{throw Error('Early server exit')})])
    const url=line.toString().trim().split(' ').at(-1)
    assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/)
    const get=async path=>fetch(url+path,{signal:AbortSignal.timeout(3000),redirect:'error',credentials:'omit'})
    const health=await (await get('/healthz')).json()
    assert.equal(health.ready,true)
    assert.equal(health.mode,args.length?'watch':'demo')
    const html=await (await get(args.length?'/lab':'/')).text()
    assert.equal(html,await readFile(new URL('../Parallax.html',import.meta.url),'utf8'))
    assert.equal((await get('/.parallax/last.json')).status,404)
    if(args.length){
      const snap=await (await get('/snapshot')).json()
      const report=await (await get('/review')).text()
      assert.equal(snap.current.csv,await readFile(new URL('../data/observations.csv',import.meta.url),'utf8'))
      const summary=await (await get('/claims')).json()
      assert.equal(summary.blob,null)
      assert.deepEqual(summary.claims.map(c=>c.verdict),['Revise','Supported','Revise'])
      assert.equal(summary.claims.filter(c=>c.withdrawn).length,0)
      assert.match(report,/Revise/)
      assert.match(report,/30.44%/)
    }
    console.log('PASS ·',health.mode,'loopback readiness, HTML and expected evidence')
  } finally {
    if(child.exitCode===null) {
      const done=once(child,'exit')
      child.kill('SIGTERM')
      await done
    }
  }
}
console.log('PASS · both child servers exited')
