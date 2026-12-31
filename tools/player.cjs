// Check the file:// tour from a clean browser profile with networking off.
const {chromium}=require('playwright')
const path=require('node:path')
const fs=require('node:fs/promises')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
async function player() {
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking'],
    ...(process.env.PARALLAX_CHROME==='1'?{channel:'chrome'}:{})})
  const errors=[],external=[]
  try {
    const context=await browser.newContext({offline:true,reducedMotion:'reduce',viewport:{width:1440,height:930}})
    const p=await context.newPage()
    p.setDefaultTimeout(8000)
    p.on('pageerror',e=>errors.push(e.message))
    p.on('request',r=>{if(/^https?:/i.test(r.url())) external.push('remote request')})
    await p.goto(pathToFileURL(path.join(root,'index.html')).href)
    const codec=await p.locator('video').evaluate(v=>v.canPlayType('video/mp4; codecs="avc1.640028"'))
    assert.ok(codec,'Use a local H.264-capable browser for this check. PARALLAX_CHROME=1 selects installed Chrome.')
    await p.waitForFunction(()=>document.querySelector('video').readyState>=1)
    assert.equal(await p.locator('video').evaluate(v=>v.duration),48)
    assert.equal(await p.locator('ol button').count(),12)
    assert.equal(await p.locator('#sprite li').count(),3)
    await p.locator('a[href="#sprite"]').click()
    assert.match(await p.locator('#sprite').innerText(),/HTTP 503 · Report withheld/)
    await p.evaluate(()=>scrollTo(0,0))
    const fits=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await fits()
    await p.evaluate(()=>document.fonts.ready)
    for(const width of [320,375,390,680,768,880,1024,1440]){
      await p.setViewportSize({width,height:900})
      await fits()
    }
    for(const i of [0,7,8,9,10,11]) {
      const button=p.locator('ol button').nth(i)
      await button.focus()
      await p.keyboard.press('Enter')
      await p.waitForFunction(n=>{
        const v=document.querySelector('video')
        return !v.paused && !v.seeking && v.currentTime>n*4 && v.currentTime<n*4+3
      },i)
      assert.equal(await button.getAttribute('aria-current'),'time')
      if(i===0) {
        await p.waitForFunction(()=>document.querySelector('video').currentTime>=1.25)
        await p.evaluate(()=>scrollTo(0,0))
        await p.screenshot({path:path.join(root,'evidence/player.png'),fullPage:true})
      }
      await p.locator('video').evaluate(v=>v.pause())
    }
    await p.locator('a[href="Parallax.html#connector"]').click()
    await p.waitForSelector('.flowBoard')
    await p.locator('.flowCall button').click()
    await p.waitForSelector('.noEvidence')
    assert.deepEqual(errors,[])
    assert.deepEqual(external,[])
    const note='PASS · 48 s local MP4 decoded, 12 chapters, 6 keyboard seeks, 8 viewport widths, replay deep link, no external page requests or page errors. Chromium '+browser.version()+'\n'
    await fs.writeFile(path.join(root,'evidence/player.txt'),note)
    console.log(note.trimEnd())
  } finally {await browser.close()}
}
player().catch(e=>{console.error(e.message);process.exitCode=1})
