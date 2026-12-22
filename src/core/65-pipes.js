
/* ══════════════════════════════════════════════════════════════
   Sprinkler design: pipes, flexi hoses, and the measurements on them
   A pipe is a run of points. A head on a pipe is held by its distance
   along it (h.s); a head on a flexi stays where it was put and the hose
   runs to a tap on the pipe, the nearest point unless the designer slid
   it (h.tap). Everything drawn comes out of designPrims, so the screen,
   the PDF and the PNG cannot disagree.
   ══════════════════════════════════════════════════════════════ */

const DESIGN_DEFAULTS = {measHead:true, measPipe:true, autoFlexi:true, reachMm:2500, pipeHeadType:"sp-exposed"};
function design(){ return state.doc.design = {...DESIGN_DEFAULTS, ...state.doc.design}; }
function reachPx(){ const mm=mmPerPx(); return mm ? design().reachMm/mm : 150; }

function pipeLen(pts){
  let d=0; for(let i=1;i<pts.length;i++) d+=Math.hypot(pts[i].x-pts[i-1].x, pts[i].y-pts[i-1].y);
  return d;
}
function pipeAt(pts, s){
  let left=Math.max(0, s);
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1], b=pts[i], L=Math.hypot(b.x-a.x,b.y-a.y);
    if(left<=L || i===pts.length-1){
      const f=L? Math.min(1, left/L) : 0;
      return {x:a.x+(b.x-a.x)*f, y:a.y+(b.y-a.y)*f, dx:L?(b.x-a.x)/L:1, dy:L?(b.y-a.y)/L:0};
    }
    left-=L;
  }
  return {x:pts[0].x, y:pts[0].y, dx:1, dy:0};
}
function nearestOnPipe(p, pts){
  let best=null, run=0;
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1], b=pts[i], dx=b.x-a.x, dy=b.y-a.y, L2=dx*dx+dy*dy, L=Math.sqrt(L2);
    const f=L2? Math.max(0, Math.min(1, ((p.x-a.x)*dx+(p.y-a.y)*dy)/L2)) : 0;
    const x=a.x+dx*f, y=a.y+dy*f, d=Math.hypot(p.x-x,p.y-y);
    if(!best || d<best.d) best={d, x, y, s:run+L*f};
    run+=L;
  }
  return best;
}
function nearestPipe(p, maxD){
  let best=null;
  for(const pipe of page().pipes){
    const n=nearestOnPipe(p, pipe.pts);
    if(n && n.d<=maxD && (!best || n.d<best.d)) best={...n, pipe};
  }
  return best;
}

function tapOf(h, pts){
  if(h.conn==="on") return h.s||0;
  return h.tap!=null ? Math.min(h.tap, pipeLen(pts)) : nearestOnPipe(h, pts).s;
}
/* The hose leaves the pipe square and bends to the head. */
function flexiCurve(h, pts){
  const t=pipeAt(pts, tapOf(h, pts));
  const vx=h.x-t.x, vy=h.y-t.y, d=Math.hypot(vx,vy);
  if(d<1) return [{x:t.x,y:t.y},{x:h.x,y:h.y}];
  const side = (-t.dy*vx + t.dx*vy)>=0 ? 1 : -1;
  const across=Math.abs(-t.dy*vx + t.dx*vy), along=t.dx*vx+t.dy*vy;
  let c={x:t.x-t.dy*side*across, y:t.y+t.dx*side*across};
  // straight out from the pipe there is no bend to draw, so bow it a little
  if(Math.abs(along)<d*0.2) c={x:t.x+vx*0.5+t.dx*d*0.18, y:t.y+vy*0.5+t.dy*d*0.18};
  const out=[];
  for(let i=0;i<=12;i++){ const u=i/12, v=1-u;
    out.push({x:v*v*t.x+2*v*u*c.x+u*u*h.x, y:v*v*t.y+2*v*u*c.y+u*u*h.y}); }
  return out;
}

/* Heads a pipe drawn this way would pick up: any not already on a pipe,
   within reach. */
function headsToJoin(pts){
  if(pts.length<2) return [];
  const r=reachPx();
  return page().heads.filter(h=>isSprinkler(h) && !h.pipeId && nearestOnPipe(h, pts).d<=r);
}
function joinHead(h, pipe){
  const n=nearestOnPipe(h, pipe.pts), mm=mmPerPx();
  h.pipeId=pipe.id; h.tap=null;
  // a head the pipe runs straight through sits on it, there is no hose
  if(n.d <= (mm ? 100/mm : 6)){ h.conn="on"; h.s=n.s; h.x=n.x; h.y=n.y; }
  else h.conn="flexi";
}
function pipeMoved(pipe){
  for(const h of page().heads) if(h.pipeId===pipe.id && h.conn==="on"){
    h.s=Math.min(h.s||0, pipeLen(pipe.pts));
    const q=pipeAt(pipe.pts, h.s); h.x=q.x; h.y=q.y;
  }
}
function headMoved(h){
  const pipe=h.conn==="on" && page().pipes.find(p=>p.id===h.pipeId);
  if(pipe){ const n=nearestOnPipe(h, pipe.pts); h.s=n.s; h.x=n.x; h.y=n.y; }
}
function dropPipe(id){
  const p=page();
  p.pipes=p.pipes.filter(x=>x.id!==id);
  for(const h of p.heads) if(h.pipeId===id){ delete h.pipeId; delete h.conn; delete h.s; delete h.tap; }
}

/* Lengths along a pipe: tap to tap, broken at every bend so each figure is
   a straight one. The free end is included when it is long enough to matter. */
function pipeStations(pipe){
  const mm=mmPerPx()||1, pts=pipe.pts, L=pipeLen(pts);
  const taps=page().heads.filter(h=>h.pipeId===pipe.id).map(h=>tapOf(h, pts));
  const bends=[]; let run=0;
  for(let i=1;i<pts.length-1;i++){ run+=Math.hypot(pts[i].x-pts[i-1].x, pts[i].y-pts[i-1].y); bends.push(run); }
  let st=[...taps, ...bends].sort((a,b)=>a-b);
  const end=500/mm;
  if(!st.length || st[0]>=end) st.unshift(0);
  if(L-st[st.length-1]>=end) st.push(L);
  return st.filter((s,i)=>!i || s-st[i-1] > 50/mm);
}

/* Walls, read from the picture of the drawing rather than its vectors, since
   some sheets carry the plan as an image. map is {w,h,dark}, dark[i]=1 for a
   dark pixel. Going out from the head, a wall is a long line square to the
   way we are looking that is either thick or has a twin close behind it.
   A light, a label or a door leaf is too short; a ceiling grid line is long
   but thin and alone. This is a first guess: every end can be dragged. */
const WALL = {runMm:900, solidMm:35, twinMm:[60,320], maxMm:6000};
function wallAhead(map, p, dx, dy, mm){
  const {w,h,dark}=map, at=(x,y)=> x>=0&&y>=0&&x<w&&y<h && dark[y*w+x];
  const X=Math.round(p.x), Y=Math.round(p.y), px=dy?1:0, py=dx?1:0;
  const need=Math.max(4, WALL.runMm/mm), max=WALL.maxMm/mm;
  const runAt=t=>{
    const x=X+dx*t, y=Y+dy*t;
    if(!at(x,y)) return 0;
    let n=1;
    for(const s of [1,-1]) for(let k=1, miss=0; k<need*1.2 && miss<=1; k++){
      if(at(x+px*k*s, y+py*k*s)){ n+=1+miss; miss=0; } else miss++;
    }
    return n;
  };
  const isLong=t=>runAt(t)>=need;
  for(let t=Math.ceil(100/mm); t<max; t++){
    if(!isLong(t)) continue;
    let e=t; while(isLong(e+1)) e++;
    if((e-t+1)*mm>=WALL.solidMm) return t;
    for(let q=e+2; (q-t)*mm<=WALL.twinMm[1]; q++) if((q-t)*mm>=WALL.twinMm[0] && isLong(q)) return t;
    t=e;
  }
  return null;
}
/* One measurement each way, to the nearer wall. The wall's own position is
   kept, so moving the head changes the figure and not the wall. */
function wallMeasures(map, p, mm){
  const out=[];
  for(const [axis,dx,dy] of [["x",1,0],["y",0,1]]){
    const a=wallAhead(map,p,dx,dy,mm), b=wallAhead(map,p,-dx,-dy,mm);
    if(a===null && b===null) continue;
    const t = b===null || (a!==null && a<=b) ? a : -b;
    out.push({axis, at:Math.round(axis==="x"?p.x:p.y)+t});
  }
  return out;
}
const measEnd = (h,m) => m.axis==="x" ? {x:m.at, y:h.y} : {x:h.x, y:m.at};

/* Heads from this tool set carry their own measurements; older loose heads
   are still dimensioned to each other. */
const ownDims = h => Array.isArray(h.meas) || !!h.pipeId;

/* What to draw for a page, in render pixels. u is the size of a dimension
   offset and arrow. draft is a pipe being drawn, so the hoses show as it
   grows. */
function designPrims(u, draft){
  const pg=page(), D=design(), mm=mmPerPx(), prims={lines:[], texts:[]};
  const line=(pts,kind,extra)=>prims.lines.push({pts,kind,...extra});
  const txt=px=> mm ? Math.round(px*mm).toLocaleString("en-US") : px.toFixed(0)+"px";
  const dim=(a,b,vx,vy)=>{
    const L=Math.hypot(b.x-a.x,b.y-a.y); if(L<1) return;
    const ux=(b.x-a.x)/L, uy=(b.y-a.y)/L, k=Math.min(u*0.45, L/3);
    line([a,b],"dim");
    for(const [q,s] of [[a,1],[b,-1]])
      line([{x:q.x+s*ux*k-uy*k*0.4,y:q.y+s*uy*k+ux*k*0.4}, q, {x:q.x+s*ux*k+uy*k*0.4,y:q.y+s*uy*k-ux*k*0.4}],"dim");
    prims.texts.push({x:(a.x+b.x)/2, y:(a.y+b.y)/2, txt:txt(L), len:L, vert:Math.abs(uy)>Math.abs(ux)});
  };
  const pipes = draft && draft.length>1 ? [...pg.pipes, {id:null, pts:draft}] : pg.pipes;
  for(const pipe of pipes){
    line(pipe.pts,"pipe",{id:pipe.id});
    const joined = pipe.id ? pg.heads.filter(h=>h.pipeId===pipe.id)
      : D.autoFlexi ? headsToJoin(draft).map(h=>({x:h.x, y:h.y, conn:"flexi"})) : [];
    for(const h of joined) if(h.conn==="flexi") line(flexiCurve(h, pipe.pts),"flexi");
    if(!D.measPipe || !pipe.id) continue;
    const st=pipeStations(pipe);
    for(let i=1;i<st.length;i++){
      const m=pipeAt(pipe.pts,(st[i]+st[i-1])/2);
      let nx=m.dy, ny=-m.dx; if(ny>1e-6 || (Math.abs(ny)<=1e-6 && nx>0)){ nx=-nx; ny=-ny; }     // above, or left of an upright run
      const a=pipeAt(pipe.pts,st[i-1]), b=pipeAt(pipe.pts,st[i]), o=u*1.7;
      const A={x:a.x+nx*o,y:a.y+ny*o}, B={x:b.x+nx*o,y:b.y+ny*o};
      line([{x:a.x+nx*u*0.7,y:a.y+ny*u*0.7},{x:a.x+nx*o*1.15,y:a.y+ny*o*1.15}],"dim");
      line([{x:b.x+nx*u*0.7,y:b.y+ny*u*0.7},{x:b.x+nx*o*1.15,y:b.y+ny*o*1.15}],"dim");
      dim(A,B);
    }
  }
  if(D.measHead) for(const h of pg.heads) for(const m of h.meas||[]) dim({x:h.x,y:h.y}, measEnd(h,m));
  return prims;
}
