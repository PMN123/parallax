// Cut a silent, captioned tour from actual browser interactions. Crops, the
// focus outline, frame labels and the running progress line are editorial.
const {spawnSync}=require('node:child_process')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const scenes=[
  ['The claim','Does a sliding filter cut compute time in half at every width?'],
  ['The input','Two algorithms process eight tiles of a NASA star map.'],
  ['The aggregate','Across 24 pairs, the median time saved was 59.08%.'],
  ['The exception','At 3px it was only 30.44%. The claim fails.'],
  ['The evidence','Open the 3px row to check all eight pairs of timings.'],
  ['A narrower claim','At 7px and 15px, both medians clear 50% in this run.'],
  ['The notebook','Save the goal, verdict and source rows together.'],
  ['First read','In this offline replay, a 32% test passes on nine pairs.'],
  ['Access denied','A simulated denial hides the report until a fresh read.'],
  ['Access restored','After 15 more pairs, 3px falls from 32.47% to 30.44%.'],
  ['Service restart','The agent still flags the claim that lost support.'],
  ['Try it locally','Rerun both filters and inspect the raw timing blocks.'],
]
const stamp=sec=>'00:00:'+String(sec).padStart(2,'0')
function captions(srt) {
  const end=srt?',000':'.000'
  const cues=scenes.map(([_,line],i)=>{
    const text=line.length>38?line.replace(/^(.{18,34}) (.+)$/,'$1\n$2').replace(' The\nclaim','\nThe claim'):line
    return (i+1)+'\n'+stamp(i*4)+end+' --> '+stamp(i*4+4)+end+'\n'+text
  })
  return (srt?'':'WEBVTT\n\n')+cues.join('\n\n')+'\n'
}
module.exports=async function recordTour(p,abs) {
  if (spawnSync('ffmpeg',['-version'],{stdio:'ignore'}).status!==0) {
    console.log('FFmpeg unavailable. Skipping optional local walkthrough.')
    return
  }
  const frames=[], W=1600,H=900
  const click=key=>p.locator('[data-act="'+key+'"]').first().click()
  const frame=await p.context().newPage()
  try {
    await frame.setViewportSize({width:W,height:H})
    await frame.setContent(`<!doctype html><meta charset="utf-8"><style>
      *{box-sizing:border-box}
      body{background:radial-gradient(ellipse at 50% 12%,#292747,#10101e 74%);color:#f9f6ff;margin:0;
        font:500 24px -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}
      header,main,footer{display:flex;align-items:center}
      header{height:80px;padding:0 53px;justify-content:space-between;gap:22px}
      header b{font-size:29px;letter-spacing:-.9px}
      header small{font:600 18px ui-monospace,monospace;letter-spacing:1.4px;color:#d1c5ff;text-transform:uppercase}
      #scope{margin-right:auto;color:#aaaec8;border-left:1px solid #65627b;padding-left:22px}
      main{height:682px;padding:8px 46px 15px;justify-content:center}
      img{display:block;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 9px 21px #08081866)}
      footer{height:138px;justify-content:center;padding:0 40px 8px;text-align:center;
        background:#1a192e;border-top:1px solid #4d496b}
      p{font-size:40px;letter-spacing:-.8px;line-height:1.19;font-weight:520;margin:0}
    </style><header><b>Parallax</b><small id="scope"></small><small id="part"></small></header>
    <main><img alt=""></main><footer><p></p></footer>`)
    await p.setViewportSize({width:1320,height:970})
    await p.addStyleTag({content:'.tourFocus{outline:3px solid #ffcf94!important;outline-offset:4px;border-radius:8px} #toast{display:none!important}'})
    // Capture the chosen DOM regions in page coordinates at the current state.
    async function shot(selector,focus,margin=15,limit=H) {
      const index=Math.floor(frames.length/2)
      const [label,caption]=scenes[index]
      await p.mouse.move(1,1)
      const clip=await p.evaluate(({selector,focus,margin})=>{
        window.scrollTo(0,0)
        document.querySelectorAll('.tourFocus').forEach(el=>el.classList.remove('tourFocus'))
        if (focus) document.querySelector(focus).classList.add('tourFocus')
        const boxes=Array.from(document.querySelectorAll(selector),el=>el.getBoundingClientRect())
        if (!boxes.length) throw Error('No shot target '+selector)
        const left=Math.max(0,Math.floor(Math.min(...boxes.map(b=>b.left))-margin))
        const top=Math.max(0,Math.floor(Math.min(...boxes.map(b=>b.top))-margin))
        const right=Math.min(innerWidth,Math.ceil(Math.max(...boxes.map(b=>b.right))+margin))
        const bottom=Math.min(innerHeight,Math.ceil(Math.max(...boxes.map(b=>b.bottom))+margin))
        return {x:left,y:top,width:right-left,height:bottom-top}
      },{selector,focus,margin})
      clip.height=Math.min(clip.height,limit)
      assert.ok(clip.width>=240 && clip.height>=60,'Shot is too small: '+selector)
      const screenshot=await p.screenshot({clip,animations:'disabled'})
      await frame.evaluate(async({data,index,label,caption})=>{
        document.querySelector('#part').textContent=String(index+1).padStart(2,'0')+' / 12   ·   '+label
        document.querySelector('#scope').textContent=index>=7 && index<=10?'Offline replay · simulated gateway':'Local demo'
        const line=document.querySelector('p')
        line.textContent=caption
        if (line.offsetHeight>105 || line.offsetWidth>1520) throw Error('Caption overflow')
        const img=document.querySelector('img')
        img.src='data:image/png;base64,'+data
        await img.decode()
      },{data:screenshot.toString('base64'),index,label,caption})
      frames.push(await frame.screenshot({animations:'disabled'}))
    }
    await p.waitForSelector('.Revise')
    await shot('.mast,.hero,.provenance')
    await shot('.hero,.provenance','.hero h1')
    await click('source')
    await shot('#dialogTitle,dialog img.map,dialog p:nth-of-type(2)')
    await click('close')
    await shot('.provenance,.cards','.provenance')
    await shot('.cards','.barRow.pooled')
    await shot('.chart,.counts','.barRow.pooled',23)
    await shot('.chart,.counts','.barRow.miss',23)
    await shot('.cards','.finding')
    await p.locator('.barRow.miss').click()
    await shot('dialog[open]')
    await shot('dialog table','dialog table')
    await click('close')
    await click('edit')
    await p.locator('[value="3px"]').uncheck()
    await shot('dialog[open]','fieldset')
    await p.locator('#policy button[type=submit]').click()
    await p.waitForSelector('.Supported')
    await shot('.cards','.review .spread')
    await click('save')
    await click('book')
    await shot('.full h2,.full .sub,.note','.note')
    await click('note')
    await shot('dialog[open] h2,dialog[open] pre',null,12,300)
    await click('close')
    await click('flow')
    await shot('.flowTitle,.chapters,.flowBoard')
    await shot('.flowCall,.claimList','.rule[data-id="2"]')
    const next=()=>p.locator('.flowCall button').click()
    await next()
    await shot('.chapters,.flowBoard')
    await shot('.trace,.flowCall,.noEvidence','.noEvidence')
    await next()
    await shot('.flowBoard')
    await shot('.flowCall,.claimList','.rule.lost')
    await next()
    await shot('.chapters,.flowBoard')
    await shot('.flowCall,.claimList,.blobLine','.blobLine')
    await click('watch')
    await click('edit')
    await click('default')
    await shot('.hero,.provenance','[data-act="measure"]')
    await click('measure')
    await p.locator('.source').filter({hasText:'Device run'}).waitFor({timeout:35000})
    await click('runs')
    await shot('.full h2,.full .sub,[data-act="raw"],.filters,table thead,table tbody tr:nth-child(5)','[data-act="raw"]')
  } finally {await frame.close()}
  assert.equal(frames.length,scenes.length*2)
  const duration=scenes.length*4
  const result=spawnSync('ffmpeg',['-y','-loglevel','error','-threads','2','-f','image2pipe','-framerate','1/2',
    '-vcodec','png','-i','pipe:0','-f','lavfi','-i','color=c=0xbcaeff:s=1600x6:r=24:d='+duration,
    '-filter_complex_threads','2','-filter_complex','[0:v]fps=24,format=yuv420p[page];[page][1:v]overlay=x=-w+w*t/'+duration+':y=894:shortest=1,format=yuv420p[out]',
    '-map','[out]','-an','-frames:v',String(duration*24),'-c:v','libx264','-threads','2','-crf','15',
    '-preset','veryfast','-movflags','+faststart',abs('evidence/walkthrough.mp4')],
    {input:Buffer.concat(frames),timeout:120000})
  if (result.status!==0) throw Error(result.error?.message||result.stderr.toString())
  const poster=spawnSync('ffmpeg',['-v','error','-threads','1','-i',abs('evidence/walkthrough.mp4'),
    '-frames:v','1','-q:v','2','-threads','1','-y',abs('evidence/poster.jpg')],{timeout:15000})
  if (poster.status!==0) throw Error('Video poster failed')
  for (const ext of ['vtt','srt']) await fs.writeFile(abs('evidence/walkthrough.'+ext),captions(ext==='srt'))
  console.log('Rendered',duration,'seconds from',frames.length,'local UI captures with open captions, SRT and WebVTT.')
}
