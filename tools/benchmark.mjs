import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import {runBench} from '../src/bench.mjs'
import {evaluate,percent} from '../src/agent.mjs'
const input=await readFile(new URL('../data/nasa-4851.jpg',import.meta.url))
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
if (digest(input)!=='8d2e7e8d515e238deaf90e2b7fb11b2838b6e8db64f933a57540d894468148aa') throw Error('Input digest mismatch')
const ff=spawnSync('ffmpeg',['-loglevel','error','-threads','1','-i','pipe:0','-filter_threads','1','-f','rawvideo','-pix_fmt','rgb24','-frames:v','1','pipe:1'],{input,maxBuffer:2097152,timeout:5000})
if(ff.status!==0 || ff.stdout.length!==3*1024*512) throw Error('FFmpeg required for CLI JPEG decoding')
const pixels=Uint8Array.from({length:1024*512},(_,i)=>ff.stdout[3*i])
const data=await runBench(pixels)
const result=evaluate(data.csv)
const receipt={runtime:process.version,architecture:process.arch,os:process.platform,
  decoder:spawnSync('ffmpeg',['-version'],{encoding:'utf8'}).stdout.split('\n')[0],
  sourceSha256:digest(input),redChannelSha256:digest(pixels),...data}
await writeFile(new URL('../evidence/local-run.json',import.meta.url),JSON.stringify(receipt,null,2)+'\n')
await writeFile(new URL('../evidence/local-run.csv',import.meta.url),data.csv)
console.log(result.status, [...result.groups,result.pooled].map(g=>[g.name,percent(g.ratio)]))
console.log(data.samples.reduce((a,b)=>a+b.matched,0),'matching output values of',data.samples.reduce((a,b)=>a+b.expected,0))
