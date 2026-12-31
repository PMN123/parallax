// Separate private Sprite service. Fly authenticates the connector at the
// service URL. Only the public benchmark file may leave this process.
import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'
import {feedPath, readPublicFeed} from './gateway.mjs'

export function feedService(fetchImpl = fetch) {
  return createServer(async (req,res) => {
    res.setHeader('Cache-Control','no-store')
    if (req.method !== 'GET') return res.writeHead(405,{Allow:'GET'}).end()
    if (req.url !== feedPath) return res.writeHead(404).end()
    if (req.headers['transfer-encoding'] || Number(req.headers['content-length'] ?? 0) !== 0) {
      return res.writeHead(400).end()
    }
    try {
      // No user-controlled URL, query parameters, headers or credentials.
      const {csv,sha} = await readPublicFeed(fetchImpl)
      const bytes = Buffer.from(csv)
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({
        type:'file', path:'data/observations.csv', encoding:'base64',
        size:bytes.length, content:bytes.toString('base64'), sha,
      }))
    } catch {
      res.writeHead(502).end()
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 3 || process.argv[2] !== '--private-sprite') {
    throw Error('Run only behind an authenticated Fly service URL on a separate Sprite')
  }
  feedService().listen(8091,'0.0.0.0')
}
