const $ = selector => document.querySelector(selector)
const main=$('#main'), dialog=$('#dialog')
const paths={
  flow:'M4 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M4 8v8 M4 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M5 14c0-2 2-3 7-3s7-1 7-3 M19 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  watch:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  runs:'M4 5h16v14H4z M4 10h16 M4 15h16 M10 5v14',
  book:'M5 5a2 2 0 0 1 2-2h12v18H7a2 2 0 0 1-2-2z M5 19a2 2 0 0 1 2-2h12 M10 3v8l2-2 2 2V3',
  source:'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0 M4 6v12a8 3 0 0 0 16 0V6 M4 12a8 3 0 0 0 16 0',
  help:'M22 12A10 10 0 1 0 2 12a10 10 0 1 0 20 0 M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2 M12 17v.1',
  pencil:'m4 16 12-12q2-2 4 0t0 4L8 20l-5 1z M14 6l4 4',
  arrow:'M4 12h15 M13 6l6 6-6 6',reset:'M3 10a9 9 0 1 1 2 8 M3 4v6h6',
  check:'m5 12 4 4L19 6',close:'M6 6l12 12 M6 18 18 6',
  save:'M6 4h12v17l-6-4-6 4z', down:'m6 9 6 6 6-6',
  export:'M12 3v12 M7 10l5 5 5-5 M4 16v4h16v-4', warn:'M12 6v8 M12 18v.1',
  star:'M10 4Q10 13 2 13Q10 13 10 22Q10 13 18 13Q10 13 10 4z M19 2v6 M16 5h6',
  zoom:'M5 19 19 5 M8 5h11v11',pause:'M8 6v12 M16 6v12',
  test:'M9 3h6 M10 3v6L4 19q-1 2 1 2h14q2 0 1-2L14 9V3 M7 14h10',
  camera:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0',
  copy:'M8 8h12v13H8z M4 16V4h12',
  bars:'M5 19V9 M12 19V4 M19 19v-6',
  play:'M6 4 19 12 6 20z', inbox:'M3 6h18v14H3z M3 14h5l2 2h4l2-2h5',
}
function icon(id,size=17) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[id]}"/></svg>`
}
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const pill = status => `<span class="pill ${status}">${icon(status==='Supported'?'check':status==='Revise'?'warn':'pause',14)}${status}</span>`
const storeKey='parallax.1.'+BOOT.mode
let temporary=false
function readStorage(name, fallback) {
  try {return JSON.parse(localStorage.getItem(storeKey+name))??fallback} catch {return fallback}
}
function saveStorage(name,data) {
  try {localStorage.setItem(storeKey+name,JSON.stringify(data))}
  catch {temporary=true}
}
let notes=readStorage('notes',[])
if (!Array.isArray(notes)) notes=[]
notes=notes.filter(n=>typeof n?.text==='string' && typeof n?.title==='string').slice(0,12)
const filterDefaults=FILTER_POLICY
let policy, receipt, measuring=false
const profiles=()=>now?.filter?FILTERS:CAMERAS
function pickPolicy(csv) {
  const filter=isFilter(csv), fallback=filter?filterDefaults:DEFAULT_POLICY
  try {
    const saved=policyOf(readStorage(filter?'filter-policy':'policy',fallback))
    return FILTERS.includes(saved.cameras[0])===filter?saved:fallback
  } catch {return fallback}
}
let now, delta, current, previous, source, error, active='watch', filter='All', noticeTimer
let updates=[],alerts=0
const demo=BOOT.mode==='demo'
let stage=1
// Separate user-selected files cannot establish a persistent dataset identity.
const stream=()=>!demo?BOOT.mode:stage===4?'device':stage===3?'recorded':stage?'demo':null
function recheckNotes() {
  updates=notes.map(note=>{
    try {return error ? null : revisit(note,current,stream(),stage)} catch {return null}
  })
  alerts=updates.filter(u=>u?.alert).length
}
let observer
const starting=()=>BOOT.csv.split('\n').slice(0,10).join('\n')
function notify(message) {
  clearTimeout(noticeTimer)
  $('#toast').textContent=message
  noticeTimer=setTimeout(()=>$('#toast').textContent='',3600)
}
function update(csv,baseline,label) {
  if (!policy || isFilter(csv)!==FILTERS.includes(policy.cameras[0])) policy=pickPolicy(csv)
  if (isFilter(csv)!==isFilter(baseline)) baseline=null
  const review=evaluate(csv,policy)
  const change=baseline ? compare(evaluate(baseline,policy),review) : null
  now=review; delta=change; current=csv; previous=baseline; source=label; error=null
  if(dialog.open && ['log','note','rule','source'].includes(dialog.dataset.kind)) dialog.close()
  render()
}
function replay(second) {
  receipt=null
  stage=second?2:1
  update(second?BOOT.csv:starting(),second?starting():null,'Demo batch '+stage+' of 2')
}
function recorded() {
  stage=3; receipt=null; active='watch'
  update(BOOT.measured,null,'Recorded run · Node 22 · NASA SVS 4851')
}
function mast() {
  $('#nav').innerHTML=[['watch','Watch'],['runs','Run log'],['flow',demo?'Connector':'Watchlist'],['book','Notebook']].map(([key,name])=>
    `<button data-act="${key}" ${active===key?'aria-current="page"':''}>${icon(key)}${name}${key==='book'&&notes.length?` <b class="${alerts?'alert':''}">${notes.length}</b>`:''}</button>`).join('')
  $('#tools').innerHTML=`<button class="source" data-act="source">${icon('source',15)}${demo?(stage>=3?(receipt?'Device run':'NASA example'):stage?'Synthetic demo':'Local CSV'):BOOT.mode==='watch'?'Local watch':'Sprite snapshot'}${icon('down',14)}</button>
  <button class="plain" data-act="help" aria-label="How it works">${icon('help',20)}</button>`
}
function hero() {
  const scope = policy.cameras.length===3 ? 'every '+now.axis : policy.cameras.join(' and ')
  const action=!demo ? `<a class="primary" href="/lab">${icon('play')}Open local lab</a>` :
    now.filter ? `<button class="primary" data-act="measure">${icon('play',16)}${stage===0?'Run NASA benchmark':'Run on this device'}</button>` :
    stage===1 ? `<button class="primary" data-act="advance">${icon('play',16)}Replay 7 new rows</button>` :
    `<button class="primary" data-act="restart">${icon('reset',16)}Restart demo</button>`
  return `<section class="hero">
    <canvas aria-hidden="true"></canvas>
    <div class="heroContent">
      <div class="eyebrow"><i></i> ${now.filter?((demo&&stage>=3?'Star map':'Filter log')+' <em>/</em> Sliding vs direct'):'NightStack <em>/</em> v2 vs v1'}</div>
      <h1>At least <span>${policy.target}% less</span> <span class="modifier">${now.filter?'compute':'render'} </span>time<br>${now.filter?'at':'on'} ${esc(scope)}?</h1>
      <p>${now.filter?'Median per filter width · '+policy.minimum+' pairs minimum':'Median per camera · '+policy.minimum+' matched pairs minimum'}</p>
      <div class="actions">${action}<button class="edit" data-act="edit">${icon('pencil',16)}Edit claim</button></div>
    </div>
  </section>`
}
function chart() {
  const items=[...now.groups,now.pooled]
  // Always show zero and the target. Outliers are clipped to the labeled
  // drawing range only. The value column and row receipts are unbounded.
  const scores=items.filter(g=>g.ratio).map(g=>valueOfRatio(g.ratio))
  const lo=Math.max(-100,Math.min(-20,Math.floor(Math.min(...scores)/20)*20))
  const hi=Math.max(60,Math.ceil(Math.max(policy.target,...scores)/20)*20)
  const pos=x=>100*(Math.min(hi,Math.max(lo,x))-lo)/(hi-lo)
  const ticks=[]
  for (let i=lo;i<=hi;i+=hi-lo>120?40:20) ticks.push(i)
  const marks=ticks.map(x=>`<span style="left:${pos(x)}%">${x<0?'−':''}${Math.abs(x)}%</span>`).join('')
  return `<section class="card evidence">
    <div class="spread"><h2>Time saved</h2><button class="link" data-act="runs">View run log ${icon('zoom',14)}</button></div>
    <p class="sub">Median paired reduction in ${now.filter?'filter':'render'} time</p>
    <div class="chart" style="--goal:${pos(policy.target)}%;--zero:${pos(0)}%">
      <div class="plot"><div class="goal"><span>${policy.target}% goal</span></div><div class="zero"></div><div class="ticks">${marks}</div></div>
      ${items.map(g=>{
        const pooled=g===now.pooled
        const x=valueOfRatio(g.ratio)??0
        const color=pooled?'pooled':g.status
        const score=x<lo?'‹ '+percent(g.ratio):percent(g.ratio)
        return `<button data-act="inspect" data-group="${g.name}" class="barRow ${color}" aria-label="Inspect ${g.name}, ${g.count} pairs, ${esc(score)} saved">
          <span class="cam">${icon(pooled?'bars':now.filter?'runs':'camera',16)}<span>${g.name}<small>${g.count} ${g.count===1?'pair':'pairs'}</small></span></span>
          <span class="track"><span class="bar" style="left:${pos(Math.min(0,x))}%;width:${Math.abs(pos(x)-pos(0))}%"></span>${g.ratio?`<i style="left:${pos(x)}%"></i>`:''}</span>
          <b>${esc(score)}</b>
        </button>`
      }).join('')}
    </div>
    <div class="counts"><span>${icon('check',15)}${now.pooled.count} matched</span>
    <button data-act="excluded">${now.excluded} excluded ${icon('zoom',13)}</button>
    ${now.outside ? `<span>${now.outside} outside scope</span>`:''}</div>
  </section>`
}
function verdict() {
  const lead = delta?.changes[0]
  const supported=now.filter && now.status==='Revise' ? now.groups.filter(g=>g.status==='pass').map(g=>g.name) : []
  const trend = lead ? `<button class="change" data-act="inspect" data-group="${lead.name}">${lead.name} <strong>${esc(lead.from)} → ${esc(lead.to)}</strong>${icon('zoom',14)}</button>` : ''
  return `<section class="card review" aria-live="polite">
    <div class="spread"><h2>${icon('star',21)}Agent review</h2>${pill(now.status)}</div>
    <div class="finding">
      <h3>${now.headline}</h3><p>${esc(now.why)}</p>${trend}
    </div>
    <div class="wording"><div class="spread"><h4>Suggested wording</h4><button aria-label="Copy suggested wording" data-act="copy" class="plain">${icon('copy',16)}</button></div>
      <p>${esc(now.wording)}</p>
      ${supported.length?`<button class="link narrow" data-act="narrow">Recheck only ${supported.join(' and ')} ${icon('arrow',14)}</button>`:''}</div>
    <div class="actions"><button class="save" data-act="save">${icon('save',16)}Save to notebook</button><button class="plain" data-act="export" aria-label="Download report" title="Download Markdown report">${icon('export',19)}</button></div>
  </section>`
}
function watch() {
  const warning=alerts?`<button class="warning" data-act="book">${icon('book')} ${alerts===1?'A saved claim needs review':alerts+' saved claims need review'} under ${alerts===1?'its':'their'} original rules. ${icon('arrow')}</button>`:''
  const provenance=now.filter?`<button class="provenance" data-act="source">
    ${demo&&stage>=3?`<img alt="" src="${BOOT.photo}">`:icon('source')}
    <span><b>${stage>=3&&demo?(receipt?'Measured here':'Recorded on Node 22'):'Filter log'}</b>
    ${stage>=3&&demo?' · NASA star map · 8 tiles × 3 widths':' · '+esc(source)}</span>
    <span class="link">Source ${icon('zoom',14)}</span></button>`:''
  return `${hero()}${provenance}${feedAction()}${warning}<div class="cards">${chart()}${verdict()}</div>
    <section class="next"><div class="nextIcon">${icon('test',20)}</div>
      <div><h4>Next experiment</h4><p>${now.next}</p></div>
      <button class="link" data-act="inspect" data-group="${now.focus.name}">See evidence ${icon('arrow',16)}</button>
    </section>`
}
function logTable(group,nowReview=now) {
  const {policy}=nowReview
  const data=nowReview.rows.filter(r=>group==='All'||(group==='Excluded'&&r.reason&&policy.cameras.includes(r.camera))||
    (group==='Pooled'&&!r.reason&&policy.cameras.includes(r.camera))||r.camera===group)
  return `<div class="scroll" tabindex="0" role="region" aria-label="Pair details. Scroll horizontally to see all columns."><table><thead><tr><th>Line</th>${nowReview.filter?'<th>Width / tile</th><th>Direct µs</th><th>Sliding µs</th>':'<th>Camera / scene</th><th>v1 ms</th><th>v2 ms</th>'}<th>Setup</th><th>Order</th><th>Saved</th><th>Review</th></tr></thead>
    <tbody>${data.map(r=>{
      const reason=!policy.cameras.includes(r.camera)?'Outside scope':r.reason
      return `<tr class="${reason?'skipped':''}"><td>${r.line}</td><td>${r.camera} <small>${r.scene}</small></td><td>${r.a}</td><td>${r.b}</td><td>${r.rigA}/${r.rigB}</td><td>${r.order}</td><td class="${reason?'':r.ratio.n<0?'red':'mint'}">${esc(percent(r.ratio))}</td><td>${reason??'Matched'}</td></tr>`
    }).join('')}</tbody></table></div>
    ${data.length===0?'<p class="empty">No rows in this view.</p>':''}
    <p class="caption"><span class="smallOnly">Scroll across for every column. </span>${nowReview.filter?'A = direct, B = sliding. Microseconds per eight passes. Each width and tile counts once.':'A = v1, B = v2. Each camera and scene counts once.'} A negative result took longer. Both setups must be R1 and output quality must pass.</p>`
}
function logView() {
  return `<section class="card full"><div class="spread"><h2>Run log</h2><button class="link" data-act="csv">Current CSV ${icon('export')}</button></div>
  <p class="sub">${esc(source)} · ${now.rows.length} rows · ${now.filter?'filter timings':'synthetic observations'}</p>
  ${receipt?'<button class="link" data-act="raw">Download raw timing blocks and checks</button>':''}
  <div class="filters">${['All',...profiles(),'Excluded'].map(c=>`<button data-act="filter" data-group="${c}" aria-pressed="${filter===c}">${c}</button>`).join('')}</div>
  ${logTable(filter)}</section>`
}
function updateNotice(i) {
  const u=updates[i]
  if(!u) return ''
  const detail=u.delta.changes.map(c=>c.name+' '+c.from+' → '+c.to).join(', ')
  return `<div class="notice ${u.alert?'red':''}">${u.alert?'Review needed':'Evidence changed'} · ${u.delta.from} → ${u.delta.to}<br>${esc(detail)}</div>`
}
function notebook() {
  return `<section class="card full"><h2>Notebook</h2>
  <p class="sub">Up to 12 reviews in this browser. New measurements and watched files recheck original rules. Imports are standalone records. Device and reference runs may use different hardware.</p>
  ${error?'<p class="red">Rechecks paused. Source unavailable.</p>':''}
  ${notes.length?notes.map((n,i)=>`<div class="note"><div><h3>${esc(n.title)}</h3><p>${esc(n.detail)}</p><small>${esc(n.time)}</small>${updateNotice(i)}</div><button class="link" data-act="note" data-id="${i}">Read ${icon('arrow')}</button></div>`).join(''):
    `<div class="empty">${icon('book',30)}<h3>Your notebook is empty.</h3><p>Save an agent review to keep its evidence before replaying a change.</p><button class="edit" data-act="watch">Back to watch</button></div>`}
  </section>`
}
function render() {
  observer?.disconnect()
  recheckNotes()
  mast()
  main.innerHTML=active==='book'?notebook():error?
    `<section class="card full" role="alert"><h2>Review paused</h2><p>No current evidence. ${esc(error)}</p><div class="actions"><button class="edit" data-act="source">View source</button><button class="primary" data-act="reload">Reload snapshot</button></div></section>`:
    active==='flow'?flowView():active==='runs'?logView():watch()
  const canvas=$('canvas')
  if(canvas) {
    drawSky(canvas)
    observer=new ResizeObserver(()=>drawSky(canvas))
    observer.observe(canvas)
  }
  const extra=!demo&&!error?'<a href="/review">Server review · default goal</a>':location.pathname==='/lab'?'<a href="/">Back to watched source</a>':''
  $('#foot').innerHTML=`<span>Parallax · Personal evidence agent</span>${extra}<span>${error?'Source unavailable':demo&&active==='flow'?'Recorded measurements · simulated gateway':esc(source)+(now?.filter?'':' · Synthetic data')}</span>`
}
function modal(title,content,kind='default') {
  dialog.innerHTML=`<div class="spread"><h2 id="dialogTitle">${esc(title)}</h2><button data-act="close" class="plain" aria-label="Close">${icon('close',21)}</button></div>${content}`
  dialog.dataset.kind=kind
  dialog.showModal()
  dialog.scrollTop=0
}
function inspect(group) {
  const g=group==='Pooled'?now.pooled:now.groups.find(c=>c.name===group)
  const med=g?.ratio?`Median result across ${g.count} pairs, <strong>${esc(describe(g.ratio))}</strong>. `:''
  modal(group+' evidence',`<p>${med}${group==='Pooled'?'Pooled results never decide the claim.':'Source lines include the header as line 1.'}</p>
    ${logTable(group)}<button class="edit" data-act="runs">Open full run log ${icon('arrow')}</button>`,'log')
}
function editPolicy() {
  modal('Edit claim',`<p>What must the paired results show before you use the claim?</p>
    <form id="policy">
      <label>Minimum time saved (%)<input name="target" type="number" required min="1" max="80" value="${policy.target}"></label>
      <label>Minimum pairs per ${now.axis}<input name="minimum" type="number" required min="3" max="10" value="${policy.minimum}"></label>
      <fieldset><legend>Include ${now.axis}s</legend>${profiles().map(c=>`<label><input type="checkbox" name="camera" value="${c}" ${policy.cameras.includes(c)?'checked':''}>${c}</label>`).join('')}</fieldset>
      <p class="caption">Changes apply to both batches. Narrowing the scope changes the claim. Your saved notes stay intact.</p>
      <p class="issue" role="alert"></p>
      <div class="actions"><button class="primary" type="submit">Recheck claim</button><button class="plain" type="button" data-act="default">Restore defaults</button></div>
    </form>`)
  $('#policy').onsubmit=e=>{
    e.preventDefault()
    const fd=new FormData(e.target)
    try {
      applyPolicy(policyOf({target:+fd.get('target'),minimum:+fd.get('minimum'),cameras:fd.getAll('camera')}))
    } catch (err) { $('.issue').textContent=err.message }
  }
}
function applyPolicy(next) {
  policy=next
  saveStorage(now.filter?'filter-policy':'policy',policy)
  dialog.close()
  if (!error) update(current,previous,source)
  notify(temporary?'Goal updated for this session only.':'Goal updated. Both snapshots use the new rule.')
}
function help() {
  modal('How Parallax works',`<p>Before I publish a speed claim in a README, I want to know where it breaks.</p>
    <h3>1. Set a claim</h3><p>Choose the required groups, minimum time saving and sample floor. The NASA example asks if a sliding box filter halves compute time for all three widths.</p>
    <h3>2. Check the pairs</h3><p>Compute 100 × (baseline − candidate) / baseline for each pair. Check each group’s median before rounding. Count identical pairs once. Exclude conflicts, setup changes and failed checks.</p>
    <h3>3. Review changes</h3><p>A failed filter output check puts the claim on Hold. Otherwise a measured miss means Revise and incomplete coverage alone means Hold. Every selected group must pass. The pooled number is context.</p>
    <h3>4. Follow the feed</h3><p>${demo?'Connector plays a saved offline test with simulated discovery and responses.':'Watchlist shows the server’s rules, independent of your browser settings.'} The notebook rechecks saved claims under their original goals.</p>
    <p>This rule-based agent cannot verify the setup labels, quality checks or cause of a slowdown. It never publishes your wording.</p>
    <button class="primary" data-act="close">Got it</button>`)
}
function sources() {
  const mode=demo?`<img class="map" alt="Celestial star map used as input" src="${BOOT.photo}"><p>Deep Star Maps 2020 · NASA/Goddard Space Flight Center Scientific Visualization Studio · Ernie Wright. Input to two local square-sum filters. Runs stay on this device.</p>
    <p>Direct sums recompute each pixel neighborhood. Sliding sums reuse the previous window. Each tile gets three timing blocks per method and an exact output check. Compare within a run only. Hardware and JPEG decoders can differ.</p>
    <div class="actions"><button class="edit" data-act="recorded">Recorded timings</button><button class="plain" data-act="restart">Synthetic replay</button><button class="plain" data-act="flow">Offline connector replay</button></div>
    <h3>Review a local file</h3><p>Use the filter or camera CSV format. Only public or synthetic data. Up to 500 rows and 64 KiB.</p>
    <input aria-label="Load CSV" type="file" id="upload" accept=".csv,text/csv"><p role="alert" class="issue"></p>`
    :BOOT.mode==='watch'?'<p>The local server checks data/observations.csv every 3 seconds while running. This screen refreshes while visible. A failed read pauses the review.</p>':
      `<p>The Sprite reads GitHub through its configured gateway at startup${BOOT.interval?' and every '+BOOT.interval+' seconds while awake':''}. The browser cannot request more gateway reads.</p>`
  modal('Evidence source',`<p>${esc(error?'Source unavailable':source)}</p>${mode}<p class="caption">Notes and claim settings stay in browser storage if available. Export important reviews before closing.</p>`,'source')
  if ($('#upload')) $('#upload').onchange=async e=>{
    const file=e.target.files[0]
    const issue=$('.issue')
    if (!file) return
    try {
      if(file.size>65536) throw Error('File exceeds 64 KiB.')
      const content=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
      if (!issue.isConnected || !dialog.open) return
      parseCSV(content)
      receipt=null; stage=0; active='watch'; dialog.close()
      update(content,null,'Local CSV')
      notify('Reviewed the local file. Reload to restore the demo.')
    } catch (e) {issue.textContent='File rejected. '+e.message+' Previous evidence unchanged.'}
  }
}
function download(text,name,type='text/markdown') {
  const url=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}))
  const a=document.createElement('a')
  a.download=name; a.href=url; a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1500)
}
function saveNote() {
  const text=report(now,source,delta)
  if(notes.some(n=>n.text===text)) return notify('This review is already in your notebook.')
  if(notes.length>=12) return notify('Notebook full. Export or remove a note first.')
  notes.unshift({text,stream:stream(),stage,policy,csv:current,title:`${policy.target}% goal · ${now.status}`,detail:`${source} · ${policy.cameras.join(', ')} · ${now.pooled.count} pairs`,
    time:new Date().toLocaleString('en-US',{timeZone:'America/New_York',timeZoneName:'short'})})
  saveStorage('notes',notes)
  recheckNotes()
  mast()
  notify(temporary?'Saved for this session only. Export to keep it.':'Review and source rows saved to notebook.')
}
function openNote(i) {
  const n=notes[i]
  const fresh=updates[i]?`${updateNotice(i)}<p>${esc(updates[i].wording)}</p><button class="edit" data-act="restore" data-id="${i}">Review current data with this goal</button><h3>Original note</h3>`:''
  modal(n.title,`${fresh}<pre>${esc(n.text)}</pre><div class="actions">
    <button class="edit" data-act="exportNote" data-id="${i}">${icon('export')}Markdown</button>
    <button class="plain" data-act="delete" data-id="${i}">Remove note</button>
    </div>`,'note')
}
document.addEventListener('click',async e=>{
  const button=e.target.closest('button[data-act]')
  if (!button) return
  const {act,group,id}=button.dataset
  switch (act) {
    case 'close': dialog.close(); break
    case 'step': showStep(+id); break
    case 'rule': inspectRule(+id); break
    case 'receipt': download(JSON.stringify(BOOT.replay,null,2)+'\n','parallax-offline-replay.json','application/json'); break
    case 'reload': location.reload(); break
    case 'watch': case 'runs': case 'book': case 'excluded': case 'flow':
      dialog.close()
      if (act==='flow') flowStep=0
      filter=act==='excluded'?'Excluded':'All'
      active=act==='excluded'?'runs':act
      render()
      window.scrollTo(0,0)
      break
    case 'filter': filter=group; render(); break
    case 'help': help(); break
    case 'source': sources(); break
    case 'edit': editPolicy(); break
    case 'narrow': applyPolicy(policyOf({...policy,cameras:now.groups.filter(g=>g.status==='pass').map(g=>g.name)}));break
    case 'default': applyPolicy(now.filter?filterDefaults:DEFAULT_POLICY); break
    case 'recorded': dialog.close(); recorded(); break
    case 'measure': await measureHere(); break
    case 'raw': download(JSON.stringify(receipt,null,2),'timing-blocks.json','application/json'); break
    case 'advance': replay(true); notify(`7 rows received · ${delta.from} → ${delta.to}`); break
    case 'restart': dialog.close(); active='watch'; replay(false); break
    case 'inspect': inspect(group); break
    case 'save': saveNote(); break
    case 'note': openNote(+id); break
    case 'restore': active='watch'; applyPolicy(policyOf(notes[+id].policy)); break
    case 'delete': button.textContent='Confirm removal'; button.dataset.act='confirm'; break
    case 'confirm':
      notes.splice(+id,1)
      saveStorage('notes',notes)
      dialog.close()
      render()
      if (temporary) notify('Removal applies to this session only.')
      break
    case 'exportNote': download(notes[+id].text,'parallax-note.md'); break
    case 'export': download(report(now,source,delta),'parallax-review.md'); break
    case 'csv': download(current,'reviewed.csv','text/csv'); break
    case 'template': download(BOOT.csv,'observations.csv','text/csv'); break
    case 'copy':
      try {await navigator.clipboard.writeText(now.wording);notify('Wording copied.')}
      catch {modal('Copy wording',`<textarea readonly>${esc(now.wording)}</textarea>`);$('textarea').select()}
      break
  }
})
dialog.addEventListener('click',e=>{
  if (e.target!==dialog) return
  const r=dialog.getBoundingClientRect()
  if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dialog.close()
})

async function refresh() {
  try {
    const response=await fetch('/snapshot',{cache:'no-store',signal:AbortSignal.timeout(4000)})
    const snap=await response.json()
    if (!response.ok) throw Error(snap.error)
    const rerender=error || current!==snap.current.csv || (previous??null)!==(snap.previous?.csv??null) ||
      JSON.stringify(feedSnap?.claims)!==JSON.stringify(snap.claims)
    feedSnap=snap
    if(rerender) {
      if (now && now.filter!==isFilter(snap.current.csv)) filter='All'
      const label=BOOT.mode==='watch'?'Local watch · observations.csv':'GitHub blob '+snap.current.sha
      update(snap.current.csv,snap.previous?.csv,label)
    } else document.querySelectorAll('[data-check-time]').forEach(t=>{t.textContent=checkTime(snap.checkedAt)})
  } catch (e) {
    const msg=/^[A-Z_]{2,20}$/.test(e.message)?e.message:'READ_FAILED'
    if (error!==msg) {
      error=msg
      feedSnap=null
      if (dialog.open) dialog.close()
      render()
    }
  }
  if (BOOT.mode==='watch' || BOOT.interval) setTimeout(pollVisible,3000)
}
function pollVisible() {
  if (document.hidden) setTimeout(pollVisible,3000)
  else refresh()
}
if (demo) {
  recorded()
  if (location.hash==='#connector') {active='flow';render()}
}
else refresh()
async function measureHere() {
  if(measuring || !demo) return
  measuring=true
  modal('Measuring the star map',`<img class="map" id="sample" alt="NASA deep star map" src="${BOOT.photo}">
    <p>NASA/Goddard Space Flight Center Scientific Visualization Studio · Ernie Wright</p>
    <p>Comparing direct and sliding sums on eight tiles, at three widths. Keep this tab visible. Closing cancels the run.</p>
    <progress max="24" value="0"></progress><p id="step" role="status">Decoding the 1024 × 512 JPEG…</p>`)
  const photo=$('#sample')
  try {
    await photo.decode()
    if(photo.naturalWidth!==1024 || photo.naturalHeight!==512) throw Error('Input size mismatch.')
    const c=document.createElement('canvas')
    c.width=1024; c.height=512
    const ctx=c.getContext('2d')
    ctx.drawImage(photo,0,0)
    const rgba=ctx.getImageData(0,0,c.width,c.height).data
    const pixels=Uint8Array.from({length:c.width*c.height},(_,i)=>rgba[4*i])
    const result=await runBench(pixels,async(tile,width,count)=>{
      if(!photo.isConnected || !dialog.open || document.hidden) throw Error('Run interrupted.')
      $('#step').textContent=`Tile ${tile+1} of 8 · ${width}px square`
      $('progress').value=count
      await new Promise(resolve=>setTimeout(resolve,8))
    })
    if(!photo.isConnected || !dialog.open || document.hidden) return
    const total=result.samples.reduce((sum,s)=>sum+s.matched,0)
    const redChannelSha256=crypto.subtle ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pixels)),n=>n.toString(16).padStart(2,'0')).join('') : null
    if(!photo.isConnected || !dialog.open) return
    const prior=stage===4?current:null
    receipt={runtime:'browser',decoder:'Canvas 2D',sourceSha256:BOOT.digest,redChannelSha256,...result}
    stage=4
    dialog.close()
    update(result.csv,prior,'Device run · '+total.toLocaleString('en-US')+' matching values')
    notify('24 pairs measured. See Run log for raw blocks and pixel checks.')
  } catch(e) {
    if(photo.isConnected && dialog.open) $('#step').textContent=e.message+' Previous evidence unchanged.'
  } finally {measuring=false}
}
