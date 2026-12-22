
/* ══════════════════════════════════════════════════════════════
   Sprinkler design tools: placing, drawing and dragging
   ══════════════════════════════════════════════════════════════ */

const DESIGN_MODES = ["head","flexi","onpipe","pipe"];
const DCOL = {pipe:"#e02020", flexi:"#e02020", dim:"#c2185b"};
const designUnit = c => Math.max(c.width, c.height)/170;

let DARK={src:null};
function darkMap(){
  const c=state.pdfCanvas;
  if(DARK.src!==c){
    const w=c.width, h=c.height, d=c.getContext("2d",{willReadFrequently:true}).getImageData(0,0,w,h).data;
    const dark=new Uint8Array(w*h);
    for(let i=0,o=0;i<w*h;i++,o+=4) dark[i] = d[o+3]>16 && d[o]*0.299+d[o+1]*0.587+d[o+2]*0.114 < 140 ? 1 : 0;
    DARK={src:c, w, h, dark};
  }
  return DARK;
}
function measureHead(h){ h.meas = mmPerPx() ? wallMeasures(darkMap(), h, mmPerPx()) : []; }

/* g is a canvas already scaled so that one unit is a render pixel; z is how
   many device pixels that is, to keep line weights steady while zooming. */
function drawDesign(g, prims, z, selPipe){
  g.save(); g.lineCap="round"; g.lineJoin="round";
  for(const l of prims.lines){
    g.strokeStyle = l.id && l.id===selPipe ? "#ffffff" : DCOL[l.kind];
    if(l.id && l.id===selPipe){ g.lineWidth=5/z; g.strokeStyle="#d9a441"; stroke(l); g.strokeStyle=DCOL.pipe; }
    g.lineWidth=(l.kind==="dim"?1.1:l.kind==="pipe"?2.4:2)/z;
    stroke(l);
  }
  g.font=`600 ${11/z}px 'IBM Plex Mono', monospace`; g.textAlign="center"; g.textBaseline="middle";
  for(const t of prims.texts){
    const w=g.measureText(t.txt).width+6/z;
    if(!t.vert && t.len<w*0.6) continue;
    g.fillStyle="rgba(255,255,255,.92)"; g.fillRect(t.x-w/2, t.y-7/z, w, 14/z);
    g.fillStyle=DCOL.dim; g.fillText(t.txt, t.x, t.y);
  }
  g.restore();
  function stroke(l){ g.beginPath(); l.pts.forEach((q,i)=> i?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y)); g.stroke(); }
}
function designDraft(){
  if(!state.pdraft) return null;
  const pts=[...state.pdraft];
  if(state.cursor) pts.push(orthoSnap(toWorld(state.cursor), pts[pts.length-1]));
  return pts;
}
function renderDesign(){
  const v=state.view, dpr=window.devicePixelRatio||1, d=design();
  const prims=designPrims(designUnit(state.pdfCanvas), designDraft());
  if(state.dims==="off"){ prims.texts=[]; prims.lines=prims.lines.filter(l=>l.kind!=="dim"); }
  ctx.save(); ctx.setTransform(dpr*v.zoom,0,0,dpr*v.zoom,dpr*v.tx,dpr*v.ty);
  drawDesign(ctx, prims, v.zoom, state.selPipe);
  ctx.restore();

  const dot=(p,fill)=>{ const q=toScreen(p); ctx.beginPath(); ctx.arc(q.x,q.y,4.5,0,7); ctx.fillStyle=fill; ctx.fill(); ctx.strokeStyle="#fff"; ctx.lineWidth=1.2; ctx.stroke(); };
  const pipe=page().pipes.find(p=>p.id===state.selPipe);
  if(pipe) pipe.pts.forEach(q=>dot(q,"#d9a441"));
  const h=page().heads.find(x=>x.id===state.selHead);
  if(h && d.measHead && state.dims!=="off") for(const m of h.meas||[]) dot(measEnd(h,m), DCOL.dim);
  const hp=h && h.conn==="flexi" && page().pipes.find(p=>p.id===h.pipeId);
  if(hp) dot(pipeAt(hp.pts, tapOf(h,hp.pts)), DCOL.pipe);

  // where the next click would land
  if((state.mode==="flexi"||state.mode==="onpipe") && state.cursor && !state.drag){
    const wp=toWorld(state.cursor), n=nearestPipe(wp, reachPx());
    if(n){
      const q=state.mode==="onpipe"? n : wp, pts=state.mode==="flexi"? flexiCurve({...wp,conn:"flexi"}, n.pipe.pts).map(toScreen) : null;
      ctx.save(); ctx.globalAlpha=.6; ctx.strokeStyle=DCOL.pipe; ctx.lineWidth=2;
      if(pts){ ctx.beginPath(); pts.forEach((s,i)=> i?ctx.lineTo(s.x,s.y):ctx.moveTo(s.x,s.y)); ctx.stroke(); }
      const s=toScreen(q); ctx.beginPath(); ctx.arc(s.x,s.y,8,0,7); ctx.stroke(); ctx.restore();
    }
  }
}

function placeHead(wp){
  const mode=state.mode, sheet=mode==="head" && roomAt(wp) || openSheet();
  const h={id:uid("h_"), roomId:sheet.id, x:wp.x, y:wp.y, type:devId(sheet.headType), auto:false, locked:true};
  if(mode!=="head"){
    const n=nearestPipe(wp, reachPx());
    if(!n){ toast(page().pipes.length ? "No pipe within reach. Click closer to one, or raise the reach on the left." : "Draw a pipe first, with the Pipe tool."); return; }
    h.pipeId=n.pipe.id;
    if(mode==="onpipe"){ h.type=devId(design().pipeHeadType); h.conn="on"; h.s=n.s; h.x=n.x; h.y=n.y; }
    else h.conn="flexi";
  }
  snapshot();
  if(mode==="head" && sheet.id===null){
    measureHead(h);
    if(design().measHead && !h.meas.length)
      toast(mmPerPx()? "No wall found near this head, so it has no measurement." : "Set the scale first and the head can be measured to the walls.");
  }
  page().heads.push(h); state.selHead=h.id; state.selPipe=null; state.selRoom=h.roomId;
  save(); syncPanels(); draw();
}
function finishPipe(){
  const pts=(state.pdraft||[]).filter((q,i,a)=>!i || Math.hypot(q.x-a[i-1].x,q.y-a[i-1].y)>2);
  state.pdraft=null;
  if(pts.length<2){ draw(); return; }
  snapshot();
  const pipe={id:uid("p_"), pts};
  const join=design().autoFlexi ? headsToJoin(pts) : [];
  page().pipes.push(pipe); join.forEach(h=>joinHead(h,pipe));
  state.selPipe=pipe.id; state.selHead=null;
  save(); syncPanels(); draw();
  if(join.length) toast(`${join.length} head${join.length>1?"s":""} connected.`);
}
function removePipe(id){
  snapshot(); dropPipe(id); if(state.selPipe===id) state.selPipe=null;
  save(); syncPanels(); draw();
}

/* What is under the pointer among the handles and pipes. */
function designGrab(sp){
  const near=p=>{ const q=toScreen(p); return Math.hypot(q.x-sp.x,q.y-sp.y)<=9; };
  const h=page().heads.find(x=>x.id===state.selHead);
  if(h && design().measHead && state.dims!=="off") for(const m of h.meas||[]) if(near(measEnd(h,m))) return {kind:"meas", head:h, m};
  const hp=h && h.conn==="flexi" && page().pipes.find(p=>p.id===h.pipeId);
  if(hp && near(pipeAt(hp.pts, tapOf(h,hp.pts)))) return {kind:"tap", head:h, pipe:hp};
  const sel=page().pipes.find(p=>p.id===state.selPipe);
  if(sel) for(let i=0;i<sel.pts.length;i++) if(near(sel.pts[i])) return {kind:"pipept", pipe:sel, i};
  return null;
}
/* Returns true when the click was used. */
function designDown(e, sp, wp){
  const designing=DESIGN_MODES.includes(state.mode);
  if(e.button!==0 || !(designing || state.mode==="pan")) return false;
  if(state.mode==="pipe"){
    if(!state.pdraft){
      const n=nearestPipe(wp, 10/state.view.zoom);       // branch off a pipe already there
      state.pdraft=[n? {x:n.x,y:n.y} : wp]; state.selPipe=state.selHead=null;
    }else state.pdraft.push(orthoSnap(wp, state.pdraft[state.pdraft.length-1]));
    draw(); return true;
  }
  const grab=designGrab(sp);
  if(grab){
    snapshot();
    if(grab.kind==="meas" && e.altKey){ grab.head.meas=grab.head.meas.filter(m=>m!==grab.m); save(); syncPanels(); draw(); }
    else state.drag=grab;
    return true;
  }
  if(headAt(sp)){ state.selPipe=null; return false; }     // heads keep their own handling
  if(state.mode==="pan"){
    const n=nearestPipe(wp, 8/state.view.zoom);
    if(!n){ if(state.selPipe){ state.selPipe=null; draw(); } return false; }
    state.selPipe=n.pipe.id; state.selHead=null; syncPanels(); draw(); return true;
  }
  placeHead(wp); return true;
}
function designDrag(d, wp){
  if(d.kind==="meas") d.m.at = d.m.axis==="x" ? wp.x : wp.y;
  else if(d.kind==="tap") d.head.tap = nearestOnPipe(wp, d.pipe.pts).s;
  else if(d.kind==="pipept"){ d.pipe.pts[d.i]={x:wp.x,y:wp.y}; pipeMoved(d.pipe); }
  else return false;
  return true;
}

/* The tool list beside the toolbar. */
function renderSubtools(){
  const el=document.getElementById("subtools"), on=DESIGN_MODES.includes(state.mode), D=design();
  el.hidden=!on;
  document.getElementById("designBtn").classList.toggle("on", on);
  if(!on) return;
  el.querySelectorAll("[data-mode]").forEach(b=>b.classList.toggle("on", b.dataset.mode===state.mode));
  el.querySelectorAll("[data-opt]").forEach(c=>{ c.checked=D[c.dataset.opt]; });
  document.getElementById("dReach").value=D.reachMm;
}
document.getElementById("designBtn").onclick=()=>setMode(state.lastDesign||"head");
document.getElementById("subtools").addEventListener("click", e=>{
  const b=e.target.closest("[data-mode]"); if(b){ setMode(b.dataset.mode); syncPanels(); }
});
document.querySelectorAll("#subtools [data-opt]").forEach(c=>c.onchange=()=>{
  design()[c.dataset.opt]=c.checked;
  if(c.dataset.opt==="measHead" && c.checked && mmPerPx())
    page().heads.forEach(h=>{ if(h.meas && !h.meas.length) measureHead(h); });
  if(c.checked && c.dataset.opt!=="autoFlexi" && state.dims==="off"){ state.dims="all"; document.getElementById("stDims").textContent="all"; }
  save(); syncPanels(); draw();
});
document.getElementById("dReach").onchange=e=>{
  const v=parseFloat(e.target.value); design().reachMm = v>0 ? v : DESIGN_DEFAULTS.reachMm; save(); renderSubtools(); draw();
};
