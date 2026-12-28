// Original, seeded illustration. One draw per size change, no animation loop.
function drawSky(canvas) {
  const w=canvas.clientWidth, h=canvas.clientHeight
  if (!w || !h) return
  let seed=58304
  function rand() {
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    return seed/4294967296
  }
  const density=Math.min(window.devicePixelRatio||1,2)
  canvas.width=w*density
  canvas.height=h*density
  const ctx=canvas.getContext('2d')
  const mobile=w<660
  const scale=mobile ? Math.min(w/580,h/325) : Math.min(w/930,h/280)
  ctx.scale(density*scale,density*scale)
  ctx.translate(w/scale-1200,h/scale-280)
  const from=1200-w/scale, top=280-h/scale
  const gradient=(g,stops)=>{
    for (const [pos,color] of stops) g.addColorStop(pos,color)
    return g
  }
  function rect(x,y,width,height,color) {
    ctx.fillStyle=color
    ctx.fillRect(x,y,width,height)
  }
  function poly(pts,color,stroke=0) {
    ctx.beginPath()
    pts.forEach(([x,y],i)=>i===0?ctx.moveTo(x,y):ctx.lineTo(x,y))
    if (stroke) {ctx.strokeStyle=color;ctx.lineWidth=stroke;ctx.stroke()}
    else {ctx.fillStyle=color;ctx.fill()}
  }
  function circle(x,y,r,color) {
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.arc(x,y,r,0,2*Math.PI)
    ctx.fill()
  }
  function glow(x,y,r,color) {
    circle(x,y,r,gradient(ctx.createRadialGradient(x,y,0,x,y,r),[[0,color],[1,'transparent']]))
  }
  rect(from,top,1201-from,282-top,gradient(ctx.createLinearGradient(0,-25,0,235),[
    [0,'#111631'],[.32,'#2a2c68'],[.61,'#7261a8'],[.78,'#c77d9e'],[.96,'#ffb07c'],[1,'#ffcd9b']]))
  glow(836,35,240,'#6255c255')
  glow(1093,201,165,'#ffbf7e9a')
  // Diffuse galactic band
  for (let i=0;i<2600;i++) {
    const x=rand()*720+480,y=(x-770)*.34+30+(rand()+rand()+rand()-1.5)*70
    circle(x,y,rand()*5,rand()<.35?'#fee1cc08':'#e1c5fd07')
  }
  for (let i=0;i<1450;i++) {
    const x=rand()*965+240,y=rand()*219
    const alpha=rand()*(1-y/250)
    ctx.globalAlpha=alpha
    circle(x,y,rand()*.88,'#fff9ea')
  }
  ctx.globalAlpha=1
  // Long exposures sweep about the celestial pole.
  for (let i=0;i<570;i++) {
    const radius=rand()**.88*490+5, a=rand()*Math.PI*2
    const span=0.12+rand()**1.5*.89
    const x=827+radius*Math.cos(a),y=69+radius*Math.sin(a)
    const endX=827+radius*Math.cos(a+span),endY=69+radius*Math.sin(a+span)
    const color=['#ffd0a4','#f3e9ff','#d3cfff','#91d9ff'][i%4]
    ctx.lineWidth=rand()*.9+.28
    ctx.globalAlpha=.16+rand()**2*.68
    ctx.strokeStyle=gradient(ctx.createLinearGradient(x,y,endX,endY),[[0,color+'00'],[.85,color],[1,color+'cc']])
    ctx.beginPath()
    ctx.arc(827,69,radius,a,a+span)
    ctx.stroke()
  }
  ctx.globalAlpha=1
  for(const [x,y,r] of [[827,69,5],[1123,59,4],[705,134,3],[920,37,3],[624,51,4],[1032,96,2]]) {
    glow(x,y,4*r,'#ffe6ca77')
    poly([[x-r*1.5,y],[x-.6,y-.6],[x,y-r*1.9],[x+.6,y-.6],[x+r*1.5,y],[x+.6,y+.6],[x,y+r*1.9],[x-.6,y+.6]],'#fff6d7')
    circle(x,y,1.25,'#fff6d7')
  }
  // Thin streaks of sunset
  for(let i=0;i<65;i++) {
    const x=rand()*800+430, y=146+rand()*70
    poly([[x,y],[x+rand()*80,y-rand()*3],[x+20,y+1]],'#fdd3ae29')
  }
  function ridge(anchors,color,rough,highlight) {
    const edge=[]
    let drift=0
    for(let i=1;i<anchors.length;i++) {
      const [x0,y0]=anchors[i-1], [x1,y1]=anchors[i]
      for(let x=x0;x<x1;x+=2) {
        drift=drift*.8+(rand()-.5)*rough
        edge.push([x,y0+(x-x0)*(y1-y0)/(x1-x0)+drift])
      }
    }
    poly([...edge,[1202,285],[from,285]],color)
    if (highlight) {
      poly(edge,highlight,.8)
      for(let i=4;i<edge.length-4;i+=3) {
        const [x,y]=edge[i]
        if(edge[i+3][1]<y) poly([edge[i],edge[i+3],[x-9-rand()*12,y+6+rand()*17]],highlight+'38')
      }
    }
    return edge
  }
  ridge([[Math.min(from,0),200],[523,152],[600,168],[642,144],[682,165],[724,139],[785,188],[826,171],[865,190],[883,178],[946,200],[1045,194],[1116,144],[1131,156],[1174,111],[1204,138]],'#655186',4,'#efabac')
  ridge([[Math.min(from,0),188],[500,189],[638,204],[705,186],[752,203],[808,179],[879,215],[935,211],[1053,224],[1130,196],[1204,152]],'#39376b',3,'#a680aa')
  function pine(x,y,s,col) {
    rect(x-s*.036,y-s*.75,.072*s,s*.8,col)
    for(let j=0;j<4;j++){
      const width=s*(.086+j*.03),yy=y-s*(1-.165*j)
      poly([[x,yy],[x+width,yy+s*.41],[x,yy+s*.36],[x-width,yy+s*.41]],col)
    }
  }
  const near=ridge([[Math.min(from,0),221],[607,173],[724,234],[781,226],[830,242],[953,225],[1053,238],[1202,187]],'#222449',2)
  for(const [x,y] of near) if (rand()>.35) pine(x,y,rand()*15+4,'#222449')
  // Observatory under a split dome, with a lit annex and railing.
  ctx.save()
  ctx.translate(985,202)
  const metal=gradient(ctx.createLinearGradient(-52,0,52,0),[[0,'#d6a3ac'],[.1,'#967796'],[.32,'#595184'],[.6,'#282952'],[1,'#11162c']])
  rect(-49,-19,98,48,metal)
  rect(-53,-23,106,7,'#101329')
  rect(-52,-17,104,2,'#9085ac')
  for(let x=-46;x<50;x+=8) rect(x,-13,1,35,'#17183380')
  for(let x=-41;x<47;x+=14) {
    rect(x,-8,6,13,'#11152b')
    if(x<19 && x!==-13) rect(x+1,-7,3,8,'#ffd294')
  }
  ctx.beginPath()
  ctx.arc(0,-24,51,Math.PI,Math.PI*2)
  ctx.fillStyle=metal
  ctx.fill()
  for(const x of [16,32,45,51]){
    ctx.strokeStyle=x===51?'#e5b0ac':'#23234499'
    ctx.lineWidth=1
    ctx.beginPath()
    ctx.ellipse(0,-24,x,51,0,Math.PI,Math.PI*2)
    ctx.stroke()
  }
  ctx.save()
  ctx.translate(0,-24)
  ctx.rotate(-.36)
  rect(-13,-53,21,51,'#111329')
  rect(-16,-53,3,51,'#c6a0b3')
  rect(8,-53,5,51,'#34355e')
  rect(-10,-65,11,52,'#21213c')
  rect(-10,-65,2,45,'#fac29f')
  rect(-13,-67,17,5,'#10152d')
  ctx.restore()
  rect(-55,-25,110,3,'#1a1a38')
  for(let x=-55;x<=56;x+=10) rect(x,-32,1,9,'#16172b')
  rect(-55,-32,111,1,'#16172b')
  rect(-106,5,69,23,'#171a32')
  poly([[-110,6],[-88,-8],[-55,-8],[-35,6]],'#101326')
  for(let i=0;i<4;i++)rect(-97+i*13,10,6,6,'#ffa671')
  glow(-81,12,33,'#ff8d5333')
  rect(61,-11,2,39,'#10152b')
  rect(57,-10,10,1,'#131730')
  circle(62,-12,1.5,'#ffab82')
  ctx.restore()
  const ground=ridge([[Math.min(from,0),254],[580,226],[690,267],[788,282],[895,225],[1005,222],[1082,241],[1204,207]],'#101325',2.5)
  for(const [x,y] of ground) if((x<865||x>1078) && rand()<.41) pine(x,y,rand()*34+5,'#101325')
  for (const [x,y,size] of [[1183,241,117],[1140,244,85],[1102,244,47],[700,287,92],[808,279,63],[769,290,74]]) pine(x,y,size,'#0b0e20')
  // Atmospheric grain
  for(let i=0;i<17000;i++) rect(rand()*810+390,rand()*280,1,1,rand()<.5?'#fff3d815':'#04012318')
  if (!mobile) rect(from,top,1201-from,282-top,gradient(ctx.createLinearGradient(from,0,1200,0),
    [[0,'#15162c'],[.23,'#15162cfc'],[.37,'#15162ce3'],[.51,'#15162c79'],[.7,'#17172b00']]))
  else rect(from,top,1201-from,282-top,gradient(ctx.createLinearGradient(0,top,0,280),
    [[0,'#15162c'],[.41,'#15162cfa'],[.7,'#15162c6b'],[1,'#15162c00']]))
}
