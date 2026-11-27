(() => {
  'use strict';
  const canvas = document.getElementById('bamboo-scene');
  const g = canvas.getContext('2d');
  const W = 560, beatTime = 450;
  const portrait = matchMedia('(max-width: 540px) and (min-height: 680px)');
  const flowers = ['camellia', 'iris', 'osmanthus'];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pictures = {};
  let session = null, frame = 0;

  function loadArt() {
    if (pictures.garden) return;
    for (const key of ['garden', 'barrel', 'cradle', 'basin', ...flowers, ...flowers.map(key => key+'-bud')]) {
      const img = new Image();
      pictures[key] = img;
      img.onload = () => { if (session) schedule(); };
      img.src = 'assets/rain-' + key + (key === 'garden' ? '.jpg' : '.png');
    }
  }
  function ready(img) { return img?.complete && img.naturalWidth; }
  function paint(key, x, bottom, width) {
    const img = pictures[key];
    if (!ready(img)) return;
    const h = width * img.naturalHeight / img.naturalWidth;
    g.drawImage(img, x-width/2, bottom-h, width, h);
  }
  function line(x1, y1, cx, cy, x2, y2, color, width) {
    g.beginPath(); g.moveTo(x1,y1); g.quadraticCurveTo(cx,cy,x2,y2);
    g.strokeStyle=color; g.lineWidth=width; g.lineCap='round'; g.stroke();
  }
  function shadow(x,y,w) {
    const halo=g.createRadialGradient(x,y,1,x,y,w);
    halo.addColorStop(0,'#36342052'); halo.addColorStop(1,'#36342000');
    g.save();g.translate(0,y);g.scale(1,.17);g.translate(0,-y);
    g.fillStyle=halo;g.fillRect(x-w,y-w,2*w,2*w);g.restore();
  }
  function tag(x,y,label,active) {
    g.font='bold 17px "Microsoft YaHei",sans-serif';
    const w=g.measureText(label).width+14;
    g.fillStyle=active?'#87492f':'#284b43';
    g.fillRect(x-w/2,y-11,w,23);
    g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff7e0';g.fillText(label,x,y+1);
  }
  function tube(x,y,dir,fill,swing,name,active,width) {
    const stand=width*.68;
    shadow(x,y+.42*width,width*.49);
    paint('cradle',x,y+stand*.62,stand);
    g.save();g.translate(x,y);g.scale(dir?1:-1,1);g.rotate(-.105+swing*.43);
    paint('barrel',0,width*.15,width);
    if(fill) {
      g.beginPath();g.ellipse(width*.337,-width*.035,width*.077,width*.029,.43,0,Math.PI*2);
      g.fillStyle='#9ddfd9';g.fill();g.lineWidth=1.5;g.strokeStyle='#316f72';g.stroke();
    }
    g.restore();
    tag(x,y-width*.28,name+(fill?' · 一滴':' · 空'),active);
  }
  function drawDrop(from,to,t,arc,color='#84dbe5') {
    const x=from[0]+(to[0]-from[0])*t, y=from[1]+(to[1]-from[1])*t-arc*Math.sin(t*Math.PI);
    g.fillStyle=color;g.strokeStyle='#377883';g.lineWidth=1.5;
    g.beginPath();g.moveTo(x,y-7);g.bezierCurveTo(x+2,y-3,x+5,y,x+4,y+2);
    g.bezierCurveTo(x+1,y+8,x-7,y+4,x-3,y-1);g.closePath();g.fill();g.stroke();
  }
  function garden(height) {
    const img=pictures.garden;
    if (!ready(img)) { g.clearRect(0,0,W,height);return; }
    const scale=Math.max(W/img.width,height/img.height);
    const cropW=W/scale,cropH=height/scale;
    g.drawImage(img,(img.width-cropW)/2,(img.height-cropH)*.48,cropW,cropH,0,0,W,height);
  }
  function schedule() {
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(draw);
  }
  function draw(now) {
    if (!session || !g) return;
    const {level,state,before,side,start}=session;
    const H=portrait.matches?500:330, rise=H-330;
    if (canvas.height!==2*H) canvas.height=2*H;
    const many=level.nodes.length===3;
    const nodes=(many?[[137,133],[423,133],[280,204]]:[[150,169],[410,169]])
      .map(([x,y],i)=>[x,y+rise*(i===2?.73:.59)]);
    const beds=(many?[[80,303],[281,325],[480,303]]:[[97,311],[462,311]])
      .map(([x,y])=>[x,y+rise*.94]);
    const events=before?state.last:[];
    const ticks=reduced.matches?events.length:Math.max(0,(now-start)/beatTime);
    const step=Math.min(Math.floor(ticks),events.length), phase=ticks-step;
    const event=events[step];
    const shown=event?{fills:[...before.fills],dirs:[...before.dirs],blooms:[...before.blooms]}:state;
    if(event) {
      for (const e of events.slice(0,step+(phase>.78?1:0))) {
        shown.fills[e.node]=e.kind==='hold'?1:0;
        if(e.kind==='tip') {
          shown.dirs[e.node]=1-e.dir;
          shown.blooms[level.nodes[e.node].flowers[e.dir]]++;
        }
      }
    }
    g.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
    garden(H);
    const bowlX=many?380:280, bowlY=(many?254:273)+rise*.82;
    paint('basin',bowlX,bowlY,many?47:58);
    nodes.forEach(([x,y],i)=>{
      const dir=shown.dirs[i], tail=level.nodes[i].tails[dir];
      if(tail<0) return;
      const [dx,dy]=nodes[tail];
      g.setLineDash([3,7]);
      line(x,y+5,(x+dx)/2,Math.max(y,dy)+24,dx,dy,'#2c756b9c',2);
      g.setLineDash([]);
    });
    nodes.forEach(([x,y],i)=>{
      const active=event?.node===i;
      const swing=active && event.kind==='tip' ? Math.sin(phase*Math.PI) : 0;
      tube(x,y,shown.dirs[i],shown.fills[i],swing,level.nodes[i].name,active,(many?101:123)*(portrait.matches?1.13:1));
    });
    beds.forEach(([x,y],i)=>{
      const opened=shown.blooms[i]>0, w=(many?78:91)*(opened?1:.83)*(portrait.matches?1.18:1);
      shadow(x,y,w*.55);
      paint(flowers[i]+(opened?'':'-bud'),x,y,w);
    });
    if (!event) return;
    const node=level.nodes[event.node], dest=nodes[event.node];
    const mouth=[dest[0]+(event.dir?1:-1)*(many?45:54),dest[1]+7];
    const prev=events[step-1];
    const from=prev?[nodes[prev.node][0]+(prev.dir?1:-1)*44,nodes[prev.node][1]+9]:[side?444:119,35];
    if(phase<.5) drawDrop(from,dest,phase*2,prev?5:0);
    if(event.kind==='tip' && phase>=.42) {
      const bed=beds[node.flowers[event.dir]], target=[bed[0],bed[1]-31], t=Math.min(1,(phase-.42)/.45);
      drawDrop(mouth,target,t,15);
      if(node.tails[event.dir]<0) drawDrop(dest,[bowlX,bowlY-32],t,7);
      if(t===1) {
        g.beginPath();g.ellipse(target[0],target[1]+3,7+phase*7,4,0,0,Math.PI*2);
        g.strokeStyle='#fff1b2';g.lineWidth=2;g.stroke();
      }
    }
    frame=requestAnimationFrame(draw);
  }
  function display(level,state,before=null,side=0) {
    stop(); if (!g) return;
    loadArt();
    const start=performance.now();session={level,state,before,side,start};draw(start);
  }
  function stop() { cancelAnimationFrame(frame);session=null; }
  portrait.addEventListener('change',()=>{if(session)schedule();});
  window.BambooScene={display,stop,beatTime};
})();
