import {FILTER_HEADER} from './agent.mjs'
// Same clipped square window, two implementations. Both return integer sums
// for every pixel, so normalization would be identical. Each pass includes
// allocation. No padding, sampling, GPU, worker pool, or approximate math.
export function direct(pixels, n, radius) {
  const tmp=new Uint32Array(n*n), out=new Uint32Array(n*n)
  for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
    let sum=0
    const end=Math.min(n-1,x+radius)
    for(let i=Math.max(0,x-radius);i<=end;i++) sum+=pixels[y*n+i]
    tmp[y*n+x]=sum
  }
  for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
    let sum=0
    const end=Math.min(n-1,y+radius)
    for(let i=Math.max(0,y-radius);i<=end;i++) sum+=tmp[i*n+x]
    out[y*n+x]=sum
  }
  return out
}
export function sliding(pixels,n,radius) {
  const tmp=new Uint32Array(n*n), out=new Uint32Array(n*n)
  for(let y=0;y<n;y++) {
    const base=y*n
    let sum=0
    for(let i=0;i<Math.min(n,radius);i++) sum+=pixels[base+i]
    for(let x=0;x<n;x++) {
      if (x+radius<n) sum+=pixels[base+x+radius]
      if (x>radius) sum-=pixels[base+x-radius-1]
      tmp[base+x]=sum
    }
  }
  for(let x=0;x<n;x++) {
    let sum=0
    for(let i=0;i<Math.min(n,radius);i++) sum+=tmp[i*n+x]
    for(let y=0;y<n;y++) {
      if (y+radius<n) sum+=tmp[(y+radius)*n+x]
      if (y>radius) sum-=tmp[(y-radius-1)*n+x]
      out[y*n+x]=sum
    }
  }
  return out
}
const middleTime=times=>[...times].sort((a,b)=>a-b)[1]
export async function runBench(pixels,progress=()=>{},clock=()=>performance.now()) {
  if (!(pixels instanceof Uint8Array) || pixels.length!==1024*512) throw Error('Invalid star map.')
  const rows=[], samples=[], n=256, passes=8
  const start=clock()
  function block(fn,tile,radius,count) {
    let result
    const a=clock()
    for(let i=0;i<count;i++) result=fn(tile,n,radius)
    const us=Math.round((clock()-a)*1000)
    if (!Number.isSafeInteger(us) || us<1 || us>600000) throw Error('Timer resolution or load is unsuitable. Try again in a visible tab.')
    return {us,result}
  }
  for (let t=0;t<8;t++) {
    const tile=new Uint8Array(n*n)
    const x=(t%4)*n,y=Math.floor(t/4)*n
    for(let i=0;i<n;i++) tile.set(pixels.subarray((y+i)*1024+x,(y+i)*1024+x+n),i*n)
    for (const width of [3,7,15]) {
      if (clock()-start>30000) throw Error('Benchmark exceeded 30 seconds. Previous results retained.')
      const order=(t+width)%2?'AB':'BA', radius=(width-1)/2
      const a=[],b=[]
      let matched=0
      await progress(t,width,rows.length)
      // Warm both functions once per tile, then time three paired blocks.
      direct(tile,n,radius)
      sliding(tile,n,radius)
      for (let rep=0;rep<3;rep++) {
        const calls=order==='AB'?[direct,sliding]:[sliding,direct]
        const pair=calls.map(fn=>block(fn,tile,radius,passes))
        const [A,B]=order==='AB'?pair:pair.reverse()
        a.push(A.us); b.push(B.us)
        for(let k=0;k<n*n;k++) if(A.result[k]===B.result[k]) matched++
      }
      const expected=n*n*3
      const row=[width+'px','tile-'+(t+1),middleTime(a),middleTime(b),'R1','R1',matched===expected?'pass':'fail',order]
      samples.push({x,y,width,order,a,b,matched,expected})
      rows.push(row.join(','))
    }
  }
  return {
    input:'NASA SVS 4851 · celestial map · 1024 by 512 · red channel',
    method:'Direct vs sliding two-pass square sums. Times in microseconds per eight passes. Median of three blocks. One warmup per implementation per tile and size. Compare every pixel of the last output of each block.',
    passes,samples,csv:[FILTER_HEADER,...rows,''].join('\n')
  }
}
