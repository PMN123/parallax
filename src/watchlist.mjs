// Reviewed, local configuration. No connector response can change these goals.
import {readFileSync} from 'node:fs'
import {FILTERS,policyOf,evaluate,compare,percent,isFilter} from './agent.mjs'

export function rulesFrom(config) {
  if (!Array.isArray(config) || !config.length || config.length>12)
    throw Error('Use 1 to 12 watch rules.')
  const names=new Set()
  return config.map(row=>{
    const {name,target,minimum,widths}=row??{}
    if (typeof name!=='string' || !/^[A-Za-z0-9][A-Za-z0-9 .-]{0,47}$/.test(name) ||
        names.has(name.toLowerCase()) || Object.keys(row).length!==4 ||
        !Array.isArray(widths) || !widths.every(w=>FILTERS.includes(w)))
      throw Error('Use a distinct plain name and known filter widths for each rule.')
    names.add(name.toLowerCase())
    return {name,policy:policyOf({target,minimum,cameras:widths})}
  })
}
const rules=rulesFrom(JSON.parse(readFileSync(new URL('../data/watchlist.json',import.meta.url),'utf8')))

// A withdrawal means the prior release supported the exact same rule.
export function watchClaims(current,previous=null) {
  if (!isFilter(current)) return []
  return rules.map(({name,policy})=>{
    const now=evaluate(current,policy)
    const prior=previous && isFilter(previous) ? evaluate(previous,policy) : null
    const change=compare(prior,now)
    return {
      name,policy,verdict:now.status,prior:prior?.status??null,
      withdrawn:prior?.status==='Supported' && now.status!=='Supported',
      focus:now.focus.name,median:percent(now.focus.ratio),pooled:percent(now.pooled.ratio),
      lines:now.focus.pairs.map(p=>p.line),
      changes:change?.changes??[],reason:now.why,next:now.next,
    }
  })
}
