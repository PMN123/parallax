import {readFile} from 'node:fs/promises'
import {evaluate} from './agent.mjs'
import {createHash} from 'node:crypto'

const read = path => readFile(new URL('../'+path,import.meta.url),'utf8')
export async function page(mode='demo',interval=0) {
  const [frame,css,engine,sky,flow,ui] = await Promise.all(
    ['web/shell.html','web/style.css','src/agent.mjs','web/sky.mjs','web/flow.mjs','web/ui.mjs'].map(read))
  const boot = {mode,interval}
  const benchmark=(await read('src/bench.mjs')).replace("import {FILTER_HEADER} from './agent.mjs'","")
  if (mode==='demo') {
    boot.csv = await read('data/demo.csv')
    boot.measured=await read('data/recorded.csv')
    boot.replay=JSON.parse(await read('evidence/replay.json'))
    const photo=await readFile(new URL('../data/nasa-4851.jpg',import.meta.url))
    boot.digest=createHash('sha256').update(photo).digest('hex')
    if (boot.digest!=='8d2e7e8d515e238deaf90e2b7fb11b2838b6e8db64f933a57540d894468148aa')
      throw Error('Unexpected public benchmark input')
    boot.photo='data:image/jpeg;base64,'+photo.toString('base64')
    evaluate(boot.measured)
    evaluate(boot.csv)
  }
  // All scripts run as a single browser-native module, including from file://.
  const module = ['const BOOT = '+JSON.stringify(boot).replaceAll('<','\\u003c'),engine,benchmark,sky,flow,ui].join('\n\n')
  if (/<\/script/i.test(module)) throw Error('Unsafe inline module delimiter')
  return frame.replace('/* STYLE */',()=>css).replace('/* MODULE */',()=>module)
}

export async function tourPage() {
  const cues=(await read('evidence/walkthrough.vtt')).trim().split(/\r?\n\r?\n/).slice(1)
  if(cues.length!==12) throw Error('Expected twelve video chapters')
  const stamp=sec=>'00:00:'+String(sec).padStart(2,'0')+'.000'
  const list=cues.map((cue,i)=>{
    const [id,time,...lines]=cue.split(/\r?\n/)
    if (+id!==i+1 || time!==stamp(i*4)+' --> '+stamp(i*4+4) || !lines.length)
      throw Error('Unexpected cue '+(i+1))
    const words=lines.join(' ').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    return '<li><button aria-controls="film"><time datetime="PT'+i*4+'S">0:'+String(i*4).padStart(2,'0')+
      '</time><span>'+words+'</span></button></li>'
  })
  const results=JSON.parse(await read('evidence/sprite.json'))
  const stages=['First read','Access denied','Access restored']
  const facts=['24 timing pairs · Revise','Report withheld','Same file · Revise']
  if (results.length!==3) throw Error('Missing Sprite checks')
  const checks=results.map(({checkedAt,status},i)=>{
    if(new Date(checkedAt).toISOString()!==checkedAt || status!==[200,503,200][i])
      throw Error('Unexpected Sprite receipt')
    return '<li><time datetime="'+checkedAt+'">'+checkedAt.slice(11,19)+' UTC</time>'+
      '<strong>'+stages[i]+'</strong><span>HTTP '+status+' · '+facts[i]+'</span></li>'
  })
  return (await read('web/tour.html')).replace('<!-- CUES -->',()=>list.join('\n'))
    .replace('<!-- CHECKS -->',()=>checks.join('\n'))
}
