// The portable view plays a captured offline test. Only the service views
// receive snapshots, and nothing in a browser initiates connector discovery.
let feedSnap=null, flowStep=0
function checkTime(iso) {
  return new Date(iso).toISOString().slice(0,19).replace('T',' ')+' UTC'
}
function feedAction() {
  if (demo || !feedSnap) return ''
  const changes=feedSnap.claims.filter(c=>c.withdrawn).length
  return `<div class="feedLine">
    <span>Checked <time data-check-time>${esc(checkTime(feedSnap.checkedAt))}</time> · ${BOOT.mode==='watch'?'Every 3 s':BOOT.interval?'Every '+BOOT.interval+' s while awake':'At startup only'}</span>
    <button class="link ${changes?'red':''}" data-act="flow">${changes?changes+' withdrawn':feedSnap.claims.length+' server rules'} ${icon('arrow',15)}</button>
  </div>`
}
function currentStep() {
  if (demo) return BOOT.replay.steps[flowStep]
  return {claims:feedSnap.claims,blob:feedSnap.current.sha,priorBlob:feedSnap.previous?.sha,
    pairs:now.rows.length,status:200}
}
function steps() {
  const labels=['First read','Denied','Restored','Restart']
  return `<nav class="chapters" aria-label="Offline replay steps">${labels.map((label,i)=>
    `<button data-act="step" data-id="${i}" ${flowStep===i?'aria-current="step"':''}><span>0${i+1}</span>${label}</button>`).join('')}</nav>`
}
function showStep(index) {
  if (!demo || !Number.isInteger(index) || !BOOT.replay.steps[index]) return
  flowStep=index
  render()
  $('.chapters [aria-current]')?.focus({preventScroll:true})
  if (window.scrollY>100) $('#main').scrollIntoView()
}
function trace(step) {
  const local=BOOT.mode==='watch', denied=!!step.error
  const items=[
    [local?'Watched file':'GitHub Contents',denied?'Read blocked':step.pairs+' pairs'],
    [local?'Reader':demo?'Simulated gateway':'Sprites gateway',denied?'403 · Denied':local?'Validated':'200 · Validated'],
    ['Parallax',denied?'503 · Paused':step.claims.some(c=>c.withdrawn)?'Support withdrawn':'Review available'],
  ]
  return `<ol class="trace">${items.map(([label,value],i)=>
    `<li>${icon(['source','flow','star'][i],22)}<div>${label}<b>${esc(value)}</b></div>${i<2?icon('arrow',17):''}</li>`).join('')}</ol>`
}
function ruleRows(claims) {
  if(!claims.length) return '<p class="caption">The server rules apply to filter logs. The camera replay has a separate review in Watch.</p>'
  return claims.map((c,i)=>{
    const scope=c.policy.cameras.join(' · ')
    const shift=c.changes.find(change=>change.name===c.focus)
    const value=(shift?shift.from+' → ':'')+c.median
    return `<button class="rule ${c.withdrawn?'lost':''}" data-act="rule" data-id="${i}">
      <span><strong>${esc(c.name)}</strong><small>${c.policy.target}% minimum · ${esc(scope)}</small></span>
      <span class="ruleMeasure">${esc(value)}<small>${esc(c.focus)} · ${c.lines.length} pairs</small></span>
      <span class="ruleState">${pill(c.verdict)}${c.withdrawn?'<small>Was Supported</small>':''}</span>${icon('zoom',15)}</button>`
  }).join('')
}
function flowView() {
  const step=currentStep(), denied=!!step.error
  const headlines=['A claim clears the bar.','Access lost. Review paused.','The 3px result fell below 32%.','The comparison survives a restart.']
  const explanations=[
    'The first three tiles give nine pairs. The 3px median saves 32.47%, just enough for the regression check.',
    'The gateway refused the request. Parallax kept the last verified file for comparison and withheld every result until a fresh read.',
    'Fifteen more pairs bring the 3px median down to 30.44%. The pooled result still looks strong at 59.08%.',
    'The agent reads the full file again. It keeps the original nine pairs for comparison and counts no duplicate revision.',
  ]
  const next=['Simulate denial','Restore with 15 more pairs','Test restart','Replay again']
  const liveName=BOOT.mode==='watch'?'Local file':'GitHub via Sprites'
  const title=demo?'Offline connector replay':liveName+' · Watchlist'
  const summary=demo?explanations[flowStep]:'The server checks these rules on each successful read, even if no browser is open. Your personal edits stay in Watch.'
  const heading=demo?headlines[flowStep]:step.claims.some(c=>c.withdrawn)?'A claim lost support.':'Server watchlist'
  const stamp=demo?'Recorded NASA timings · simulated discovery and GitHub responses':
    `Checked <time data-check-time>${esc(checkTime(feedSnap.checkedAt))}</time> · ${BOOT.mode==='watch'?'Every 3 seconds':BOOT.interval?'Every '+BOOT.interval+' seconds while awake':'At startup only'}`
  return `<section class="connection">
    <div class="spread flowTitle"><h2>${icon('flow',22)} ${title}</h2>
    ${demo?`<button class="link" data-act="receipt">Test receipt ${icon('export',16)}</button>`:'<a class="link" href="/claims">JSON receipt</a>'}</div>
    <p class="sub">${stamp}</p>
    ${demo?steps():''}
    <div class="card flowBoard ${denied?'closed':''}">
      ${trace(step)}
      <div class="flowCall">
        <div aria-live="polite"><h3>${heading}</h3><p>${esc(summary)}</p></div>
        ${demo?`<button class="primary" data-act="step" data-id="${(flowStep+1)%4}">${next[flowStep]} ${icon(flowStep===3?'reset':'arrow')}</button>`:
        '<button class="edit" data-act="reload">Reload snapshot</button>'}
      </div>
      ${denied?`<div class="noEvidence">${icon('pause',28)}<div><strong>No evidence served</strong><p>Health, snapshot, watchlist and review all returned HTTP 503. No local example replaced the missing feed.</p></div></div>`:
      `<div class="claimList"><div class="spread"><h4>Watched claims</h4><span>Select a rule to inspect its pairs</span></div>${ruleRows(step.claims)}</div>`}
      <div class="blobLine">${step.blob?`<span>Git blob <code>${esc(step.blob.slice(0,12))}</code></span>
        ${step.priorBlob?`<span>Compared with <code>${esc(step.priorBlob.slice(0,12))}</code></span>`:''}`:
        denied?'No current file': 'Local file · no Git revision'}</div>
    </div>
    <p class="caption">${demo?'This plays a saved test with no network calls. The 32% goal was chosen after examining the run to illustrate a change. Reproduce it with <code>node tools/replay.mjs</code>.':
      'A reload reads the service snapshot. It does not request a new connector read. The 32% example was selected after measurement.'}</p>
    </section>`
}
function inspectRule(i) {
  const step=currentStep()
  const claim=step.claims?.[i]
  if (!claim) return
  const csv=demo?BOOT.measured.split('\n').slice(0,step.pairs+1).join('\n')+'\n':current
  const result=evaluate(csv,claim.policy)
  const {policy,focus}=result
  modal(claim.name,`<p>${demo?'Offline replay · ':''}${policy.target}% per width · at least ${policy.minimum} pairs each · ${esc(policy.cameras.join(', '))}</p>
    ${pill(result.status)}<p>${esc(claim.reason)}</p>
    <h3>${esc(focus.name)} evidence</h3>${logTable(focus.name,result)}
    <h3>Next experiment</h3><p>${esc(claim.next)}</p>`,'rule')
}
