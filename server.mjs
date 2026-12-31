import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {readFile,writeFile,rename,mkdir,lstat,unlink} from 'node:fs/promises'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {checkedConfig,gitBlob,readObservations} from './gateway.mjs'
import {page} from './src/page.mjs'
import {parseCSV,evaluate,isFilter,compare,report} from './src/agent.mjs'
import {watchClaims} from './src/watchlist.mjs'

const sample = new URL('./data/observations.csv',import.meta.url)
async function readWatchedFile() {
  const meta=await lstat(sample)
  if(!meta.isFile() || meta.size>65536) throw Error('Invalid local file')
  return {csv:await readFile(sample,'utf8')}
}

function assess(current,previous) {
  const result=evaluate(current.csv)
  const prior=previous?evaluate(previous.csv,result.policy):null
  const source=current.sha?'GitHub blob '+current.sha:'Local watch'
  return {review:report(result,source,compare(prior,result)),claims:watchClaims(current.csv,previous?.csv)}
}

// Keep only two validated revisions in memory. No browser request can trigger
// discovery, change the allowed file, or cause a call to GitHub.
export function makeFeed(read,state) {
  let current=null, previous=null, failure='WAITING', pending=false, review, claims, checkedAt
  return {
    async refresh() {
      if (pending) return
      pending=true
      try {
        const {csv,sha} = await read()
        parseCSV(csv)
        // Stage the comparison before replacing memory or the local checkpoint.
        // Only a successful fresh read is allowed to consult the disk.
        const disk=!current && state ? await state.load() : null
        const last=current ?? (disk && {csv:disk.csv,sha:disk.sha})
        const changed=last?.csv!==csv
        const prior=changed ? last : (previous ?? disk?.previous ?? null)
        const baseline=prior && isFilter(prior.csv)===isFilter(csv) ? prior : null
        const next={csv,sha:sha??null}
        const assessment=assess(next,baseline)
        if (state && changed) await state.save({...next,previous:baseline})
        current=next
        previous=baseline
        review=assessment.review
        claims=assessment.claims
        failure=null
      } catch (e) {
        failure=['CONFIG','DISCOVERY','UNAVAILABLE','RESTRICTED','AUTH','MISMATCH','DENIED','MISSING','RATE_LIMIT',
          'UPSTREAM','TIMEOUT','TRANSPORT','TOO_LARGE','INVALID','INTEGRITY','CHECKPOINT'].includes(e?.code) ? e.code : 'INVALID_DATA'
      } finally {checkedAt=new Date().toISOString();pending=false}
    },
    snapshot: () => failure ? {error:failure} : {current,previous,claims,checkedAt},
    checkedAt: () => checkedAt,
    review: () => failure ? null : review
  }
}

// A connector error never serves the disk copy. The prior copy is used for
// comparison only after a new successful read, with the same connector/repo.
export function diskState(config,dir=new URL('./.parallax/',import.meta.url)) {
  if (!dir.pathname.endsWith('/')) throw Error('Expected a state directory URL')
  const folder=fileURLToPath(dir).replace(/\/+$/,'')
  const path=new URL('last.json',dir)
  const key=config.repo+'@'+config.connectionId+(config.feedProvider?'#'+config.feedProvider:'')
  function validated({csv,sha}) {
    parseCSV(csv)
    if (gitBlob(csv)!==sha) throw Error('Checkpoint integrity mismatch')
    return {csv,sha}
  }
  const failure=()=>Object.assign(Error('Checkpoint integrity or storage error'),{code:'CHECKPOINT'})
  return {
    async load() {
      try {
        if (!(await lstat(folder)).isDirectory()) throw failure()
        const info=await lstat(path)
        if (!info.isFile() || info.size>300000) throw failure()
        const data=JSON.parse(await readFile(path,'utf8'))
        if (typeof data.key!=='string') throw failure()
        if (data.key!==key) return null
        if (data.previous && (data.previous.sha===data.sha || isFilter(data.csv)!==isFilter(data.previous.csv))) throw failure()
        return {...validated(data),previous:data.previous?validated(data.previous):null}
      } catch (e) {
        if (e.code==='ENOENT') return null
        throw failure()
      }
    },
    async save({csv,sha,previous=null}) {
      const tmp=new URL('pending-'+randomUUID()+'.json',dir)
      try {
        await mkdir(folder,{recursive:true,mode:0o700})
        if (!(await lstat(folder)).isDirectory()) throw failure()
        await writeFile(tmp,JSON.stringify({key,csv,sha,previous}),{mode:0o600,flag:'wx'})
        await rename(tmp,path)
      } catch {
        await unlink(tmp).catch(()=>{})
        throw failure()
      }
    }
  }
}

export function refreshSeconds(raw='0') {
  if (!/^(0|[1-9][0-9]{1,3})$/.test(raw) || (+raw!==0 && (+raw<60 || +raw>3600)))
    throw Error('PARALLAX_REFRESH_SECONDS must be zero or 60–3600')
  return Number(raw)
}
export async function application({mode='demo',config,transport,readLocal,state,interval=0}={}) {
  if (!['demo','watch','sprite'].includes(mode)) throw Error('Unsupported mode')
  if (transport && (typeof transport.discover!=='function' || typeof transport.fetchImpl!=='function'))
    throw Error('Provide both offline transport functions')
  const html = await page(mode,refreshSeconds(String(interval)))
  const lab = mode==='demo'?null:await page()
  let feed
  if (mode!=='demo') {
    feed=makeFeed(mode==='sprite' ? ()=>readObservations(config,transport) :
      readLocal ?? readWatchedFile,state)
    await feed.refresh()
  }
  const app=createServer((req,res)=>{
    res.setHeader('Content-Security-Policy',"default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Cache-Control','no-store')
    if (req.method!=='GET') return res.writeHead(405,{Allow:'GET'}).end()
    if (req.url==='/') return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html)
    if (req.url==='/lab' && lab && !feed.snapshot().error)
      return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(lab)
    if(req.url==='/healthz') {
      const failure=feed?.snapshot().error
      return res.writeHead(failure?503:200,{'Content-Type':'application/json'}).end(JSON.stringify({mode,ready:!failure,error:failure,checkedAt:feed?.checkedAt()}))
    }
    if (['/snapshot','/review','/claims'].includes(req.url) && feed) {
      const snap=feed.snapshot()
      if(req.url==='/claims' && !snap.error) {
        const {claims,checkedAt,current,previous}=snap
        const payload={checkedAt,blob:current.sha,priorBlob:previous?.sha??null,claims}
        return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(payload))
      }
      if(req.url==='/review' && !snap.error) {
        return res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'}).end(feed.review())
      }
      return res.writeHead(snap.error ? 503 : 200,{'Content-Type':'application/json'}).end(JSON.stringify(snap))
    }
    res.writeHead(404).end()
  })
  if (mode==='watch' || (mode==='sprite' && interval)) {
    app.once('listening',()=>{
      const timer=setInterval(()=>feed.refresh(),mode==='watch'?3000:interval*1000)
      app.once('close',()=>clearInterval(timer))
    })
  }
  return app
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const args=process.argv.slice(2)
  if (args.length>1 || (args.length && !['--watch','--sprite'].includes(args[0])))
    throw Error('Use node server.mjs [--watch | --sprite]')
  const mode=args[0]?.slice(2) ?? 'demo'
  const port=Number(process.env.PORT ?? 8080)
  if (!Number.isInteger(port) || port<0 || port>65535) throw Error('Invalid PORT')
  const config={repo:process.env.PARALLAX_REPO,connectionId:process.env.PARALLAX_CONNECTION_ID,
    feedProvider:process.env.PARALLAX_FEED_PROVIDER}
  if (mode==='sprite') checkedConfig(config)
  const options=mode==='sprite'?{state:diskState(config),interval:refreshSeconds(process.env.PARALLAX_REFRESH_SECONDS)}:{}
  const server=await application({mode,config,...options})
  server.listen(port,mode==='sprite'?'0.0.0.0':'127.0.0.1',()=>{
    console.log('Parallax · '+mode+' · http://127.0.0.1:'+server.address().port)
  })
  for (const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>server.close())
}
