// Each row pairs the same scene on v1 (A) and v2 (B). Setups include rig,
// settings and input stack size. Only the matching R1 setup is in scope.
export const CAMERAS = ['Lyra', 'Vega', 'Cygnus']
export const FILTERS = ['3px','7px','15px']
export const FILTER_HEADER = 'filter,tile,v1_us,v2_us,v1_setup,v2_setup,quality,order'
export const isFilter=csv=>typeof csv==='string' && csv.replace(/^\uFEFF/,'').startsWith(FILTER_HEADER)
export const HEADER = 'camera,scene,v1_ms,v2_ms,v1_setup,v2_setup,quality,order'
export const DEFAULT_POLICY = { target: 30, minimum: 3, cameras: CAMERAS }
export const FILTER_POLICY = { target: 50, minimum: 3, cameras: FILTERS }

export function policyOf({target, minimum, cameras}) {
  const names=Array.isArray(cameras) && FILTERS.includes(cameras[0]) ? FILTERS : CAMERAS
  if (!Number.isInteger(target) || target < 1 || target > 80 ||
      !Number.isInteger(minimum) || minimum < 3 || minimum > 10 ||
      !Array.isArray(cameras) || !cameras.length || cameras.length > 3 ||
      new Set(cameras).size !== cameras.length || cameras.some(c => !names.includes(c)))
    throw Error('Choose 1–3 groups, a 1–80% goal and 3–10 pairs per group.')
  return {target, minimum, cameras: names.filter(c => cameras.includes(c))}
}

export function parseCSV(csv) {
  if (typeof csv !== 'string' || csv.length > 65536 || new TextEncoder().encode(csv).length > 65536)
    throw Error('The CSV exceeds 64 KiB.')
  const [head,...lines] = csv.replace(/^\uFEFF/,'').replaceAll('\r\n','\n').replace(/\n$/,'').split('\n')
  if (head !== HEADER && head!==FILTER_HEADER) throw Error('Unexpected header. Use the example CSV column order.')
  const names=head===FILTER_HEADER?FILTERS:CAMERAS
  if (!lines.length || lines.length > 500) throw Error('Expected 1–500 pairs.')
  const seen = new Map()
  const rows = lines.map((raw,i) => {
    const line = i+2
    const parts = raw.split(',')
    const [camera,scene,a,b,rigA,rigB,quality,order] = parts
    const validTime = t => /^[1-9][0-9]{0,5}$/.test(t) && Number(t) <= 600000
    if (parts.length !== 8 || !names.includes(camera) || !/^[a-z][a-z0-9-]{0,23}$/.test(scene) ||
        !validTime(a) || !validTime(b) || ![rigA,rigB].every(r => /^R[1-9][0-9]?$/.test(r)) ||
        !['pass','fail'].includes(quality) || !['AB','BA'].includes(order))
      throw Error('Invalid pair on line '+line+'. Check the schema before reviewing this batch.')
    const key = camera + '/' + scene
    const entry = seen.get(key)
    if (!entry) seen.set(key, {raw,line})
    else if (entry.raw !== raw) entry.conflict = true
    const ratio = {n: 100*(Number(a)-Number(b)), d: Number(a)}
    return {line, key, camera, scene, a:+a, b:+b, rigA, rigB, quality, order, ratio}
  })
  for (const row of rows) {
    const first = seen.get(row.key)
    // Quarantine every conflicting copy. A new value never silently overwrites a result.
    row.reason = first.conflict ? 'Conflicting pair' :
      first.line !== row.line ? 'Duplicate of line '+first.line :
      row.rigA !== row.rigB ? 'Setup mismatch' :
      row.rigA !== 'R1' ? 'Outside setup R1' :
      row.quality !== 'pass' ? 'Quality failed' : null
  }
  return rows
}

// Keep numerator and denominator through the decision. With times <= 600,000,
// even the sum of two cross-products stays below Number.MAX_SAFE_INTEGER.
function median(pairs) {
  if (!pairs.length) return null
  const sorted = pairs.map(p => p.ratio).sort((a,b) => a.n*b.d - b.n*a.d)
  const lo = sorted[Math.floor((sorted.length-1)/2)], hi = sorted[Math.floor(sorted.length/2)]
  return lo === hi ? lo : {n:lo.n*hi.d + hi.n*lo.d, d:2*lo.d*hi.d}
}

export const valueOfRatio = r => r === null ? null : r.n/r.d
export function percent(r) {
  if (!r) return '—'
  const x = valueOfRatio(r), abs = Math.abs(x)
  const sign = x < 0 ? '−' : ''
  if (Number.isInteger(abs)) return sign + abs + '%'
  // Never print 29.999... as a clean 30% or hide the sign of a tiny regression.
  if (abs < 0.01) return x < 0 ? '>−0.01%' : '<0.01%'
  const rounded = Number(abs.toFixed(2))
  if (Number.isInteger(rounded)) {
    const less = x < (x < 0 ? -rounded : rounded)
    return (less ? '<' : '>') + sign + rounded + '%'
  }
  return sign + rounded + '%'
}
export function describe(r) {
  if (!r) return 'no pairs'
  if (!r.n) return 'no change'
  return percent({n: Math.abs(r.n), d:r.d}) + (r.n < 0 ? ' more time' : ' less time')
}

function group(name,pairs,policy) {
  const ratio = median(pairs)
  const status = pairs.length < policy.minimum ? 'short' :
    ratio.n >= policy.target*ratio.d ? 'pass' : 'miss'
  return {name, pairs, ratio, status, count:pairs.length}
}

function resultsSentence(groups,filter,target) {
  const join = list => new Intl.ListFormat('en',{type:'conjunction'}).format(list)
  const passing=groups.filter(g=>g.status==='pass')
  const misses=groups.filter(g=>g.status==='miss')
  if (filter && passing.length && misses.length && passing.length+misses.length===groups.length) {
    const supported=join(passing.map(g=>g.name))
    const caveat=misses.map(g=>'At '+g.name+', the median was '+describe(g.ratio)+' ('+g.count+' pairs).').join(' ')
    return 'On these tiles, the sliding filter saved a median of at least '+target+
      '% over direct sums at '+supported+'. '+caveat
  }
  const parts=[]
  for (const [direction,verb] of [[1,'saved a median of'],[-1,'took a median of'],[0,'had no median change']]) {
    const items=groups.filter(g=>g.status!=='short' && Math.sign(g.ratio.n)===direction)
    if (!items.length) continue
    const summary=join(items.map(g=>(direction ? percent({n:Math.abs(g.ratio.n),d:g.ratio.d})+
      (direction<0?' longer on ':' on ') : 'on ')+
      g.name+' ('+g.count+' pairs)'))
    parts.push((parts.length?'It ':filter?'the sliding filter ':'NightStack v2 ')+verb+' '+summary)
  }
  const incomplete=groups.filter(g=>g.status==='short')
  const intro=filter?'Compared with direct sums on these tiles, ':'In synthetic tests against v1, '
  const text = parts.length ? intro+parts.join('. ')+'.' : ''
  const caveat=incomplete.length ? 'We need more pairs for '+join(incomplete.map(g=>g.name))+'.' : ''
  return [text,caveat].filter(Boolean).join(' ')
}

function nextExperiment(short, missed, weakest, policy) {
  if (short.length) {
    const g = short[0], need = policy.minimum - g.count
    return 'Collect '+need+' more distinct '+g.name+' '+(need===1?'pair':'pairs')+
      ' on R1. Alternate which version runs first.'
  }
  const focus = missed[0] ?? weakest
  const poorer = focus.pairs.filter(p => p.ratio.n < policy.target*p.ratio.d)
  if (poorer.length && new Set(poorer.map(p => p.order)).size === 1) {
    const order = poorer[0].order
    return 'Every '+focus.name+' miss ran v'+(order==='BA'?'2':'1')+
      ' first. Run fresh scenes in reverse order to check for an order effect.'
  }
  return 'Retest '+focus.name+' on new scenes with alternating run order. It has the '+
    (missed.length ? 'largest shortfall.' : 'smallest margin over the goal.')
}

export function evaluate(csv, requested) {
  const filter=isFilter(csv)
  const axis=filter?'filter size':'camera'
  const policy = policyOf(requested??(filter?FILTER_POLICY:DEFAULT_POLICY))
  if (filter!==FILTERS.includes(policy.cameras[0])) throw Error('Mismatched evidence type.')
  const rows = parseCSV(csv)
  const inScope = rows.filter(r => policy.cameras.includes(r.camera))
  const valid = inScope.filter(r => !r.reason)
  const groups = policy.cameras.map(c => group(c,valid.filter(p => p.camera===c),policy))
  const ranked = [...groups].sort((a,b) => (valueOfRatio(a.ratio) ?? -Infinity) - (valueOfRatio(b.ratio) ?? -Infinity))
  const short = groups.filter(g=>g.status==='short').sort((a,b)=>a.count-b.count)
  const missed = ranked.filter(g=>g.status==='miss')
  const qualityFailure=filter && inScope.find(r=>r.quality==='fail')
  const status = qualityFailure?'Hold': missed.length ? 'Revise' : short.length ? 'Hold' : 'Supported'
  const pooled = group('Pooled',valid,policy)
  const weakest = ranked[0]
  const focus = qualityFailure?groups.find(g=>g.name===qualityFailure.camera):missed[0] ?? short[0] ?? weakest
  let headline, why
  if (qualityFailure) {
    headline = 'Output mismatch.'
    why = 'Line '+qualityFailure.line+' failed the output check. Review correctness before comparing speed.'
  } else if (missed.length) {
    headline = focus.name + (focus.ratio.n < 0 ? ' got slower.' : ' missed the goal.')
    why = (pooled.status === 'pass' && groups.length > 1 ?
      'The pooled median clears '+policy.target+'%, but ' : 'On these pairs, ') +
      focus.name+' shows '+describe(focus.ratio)+'.'
    if (short.length) why += ' Coverage is also incomplete.'
  } else if (short.length) {
    headline = 'More pairs needed.'
    why = focus.name+' has '+focus.count+' of '+policy.minimum+' required pairs. A pooled result cannot fill the gap.'
  } else {
    headline = groups.length===1 ? focus.name+' clears the goal.' :
      'Every '+(groups.length<3?'selected ':'')+axis+' clears the goal.'
    why = (groups.length>1 ? 'The smallest reduction is ' : 'The median reduction is ')+
      percent(weakest.ratio)+' on '+weakest.name+', across '+weakest.count+' pairs.'
  }
  const wording = qualityFailure?'No filter speed claim until every selected output passes the quality check.':resultsSentence(groups,filter,policy.target)
  return {policy, rows, groups, pooled, status, headline, why, focus, wording,filter,axis,
    excluded: inScope.length-valid.length, outside:rows.length-inScope.length,
    next: qualityFailure?'Reproduce the mismatch on '+qualityFailure.key+' before timing again.':nextExperiment(short,missed,weakest,policy).replace('scenes',filter?'tiles':'scenes')
      .replace('v1 first',filter?'direct first':'v1 first').replace('v2 first',filter?'sliding first':'v2 first')}
}

export function compare(before,now) {
  if (!before) return null
  if (JSON.stringify(before.policy)!==JSON.stringify(now.policy)) throw Error('Compare the same policy on both snapshots.')
  const changes = now.groups.flatMap((g,i) => {
    const old = before.groups[i]
    const signature = p => [p.key,p.a,p.b,p.order].join('/')
    if (g.pairs.map(signature).sort().join('|')===old.pairs.map(signature).sort().join('|')) return []
    return [{name:g.name, from:percent(old.ratio), to:percent(g.ratio), flipped:old.status!==g.status}]
  }).sort((a,b) => Number(b.flipped)-Number(a.flipped))
  return {from:before.status, to:now.status, changes, added:now.rows.length-before.rows.length}
}

// Revisit the precise statement saved earlier, even if the user now asks a
// different question. Never compare unrelated sources or a reversed demo.
export function revisit(note, csv, stream, stage) {
  if (!stream || note.stream!==stream || note.stage>stage || note.csv===csv) return null
  const saved=evaluate(note.csv,note.policy)
  const fresh=evaluate(csv,note.policy)
  const delta=compare(saved,fresh)
  if (!delta.changes.length && delta.from===delta.to) return null
  const alert=saved.status==='Supported' && fresh.status!=='Supported'
  return {alert, delta, headline:fresh.headline, wording:fresh.wording}
}

export function report(result,source,delta=null) {
  const {policy, groups, rows, status, wording, next, pooled, excluded, outside} = result
  return [
    '# '+(result.filter?'Sliding filter':'NightStack v2')+' · '+status,'',
    (result.filter?'Filter timing log · ':'Synthetic evidence only · ')+source,'',
    'Goal: at least '+policy.target+'% median paired time saved on each of '+policy.cameras.join(', ')+
      ' with at least '+policy.minimum+' valid pairs per '+result.axis+'.',
    'Rule: median of 100 × (v1 − v2) / v1 per '+result.axis+'. Both setups must be R1 and quality must pass.',
    'One pair per '+(result.filter?'size and tile':'camera and scene')+'. Conflicts invalidate all copies. Decisions use unrounded medians.',
    ...(delta ? ['Previous verdict under this policy: '+delta.from+'.',
      ...delta.changes.map(c=>c.name+' moved from '+c.from+' to '+c.to+'.')] : []),'',
    wording,'','| '+(result.filter?'Width':'Camera')+' | Valid | Median saved | Source lines |','| --- | ---: | ---: | --- |',
    ...[...groups,pooled].map(g=>'| '+g.name+' | '+g.count+' | '+percent(g.ratio)+' | '+g.pairs.map(p=>p.line).join(', ')+' |'),
    '', 'Pooled median is descriptive only. '+excluded+' excluded in scope. '+outside+' outside scope.',
    'Next test: '+next,'','## Audit trail','',
    result.filter?'| Line | Width | Tile | v1 µs | v2 µs | Setups | Quality | Order | Decision |':'| Line | Camera | Scene | v1 ms | v2 ms | Setups | Quality | Order | Decision |',
    '| --- | --- | --- | ---: | ---: | --- | --- | --- | --- |',
    ...rows.map(r=>'| '+[r.line,r.camera,r.scene,r.a,r.b,r.rigA+'/'+r.rigB,r.quality,r.order,
      !policy.cameras.includes(r.camera)?'Outside scope':r.reason||'Included'].join(' | ')+' |'),
    '', result.filter?'A = direct, B = sliding. Descriptive results for these inputs only. See the timing receipt for raw blocks.':'A = v1, B = v2. These are fixture observations, not measured software performance.',''
  ].join('\n')
}
