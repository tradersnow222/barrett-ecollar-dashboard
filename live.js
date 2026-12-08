// Live signal monitor, shared by the home page (Pi) and the hosted page.
//   const M = ECLLive.mount(element, {source:"sse" | "poll", base:"" | tunnelUrl})
//   M.addLevels([[t,db],...])  M.press(p)  M.setSource(kind, base)
// Draws a lab-notebook strip chart: the signal level at 27.145 MHz over the last 60 s, a dashed noise floor,
// and a marker for every press (color and shape by button). The y range follows the data. Plain canvas, no libraries, no glow.
// sse: EventSource <base>/events (home network). poll: GET <base>/api/levels?since=t every 700 ms
// (the Cloudflare quick tunnel does not stream SSE, so the public page uses polling).
(function(){
"use strict";
const CSS=`
.lm{margin-top:0}
.lm-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:4px 16px}
.lm h3{font-size:16px;font-weight:600}
.lm .lm-note{font-size:14px;color:var(--ink-3,#6b6862)}
.lm .lm-note.on{color:var(--ink,#1c1b19)}
.lm canvas{width:100%;height:210px;display:block;margin-top:8px}
@media(max-width:600px){.lm canvas{height:180px}}
.lm-leg{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:13px;color:var(--ink-2,#4e4c47);margin-top:6px}
.lm-leg span{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.lm-leg span::before{content:"";width:10px;height:10px;background:var(--c);flex:none}
.lm-leg .circle::before{border-radius:50%}
.lm-leg .diamond::before{transform:rotate(45deg) scale(.82)}
.lm-leg .tri::before{clip-path:polygon(50% 0,100% 100%,0 100%)}
.lm-leg .dash::before{width:16px;height:0;background:none;border-top:2px dashed var(--c)}`;
function addCss(){if(document.getElementById("lm-css"))return;const s=document.createElement("style");s.id="lm-css";s.textContent=CSS;document.head.appendChild(s)}
const FB={ink:"#ecebe6","ink-2":"#bdbab2","ink-3":"#9a978f",rule:"#34332f","rule-2":"#262523",warn:"#e0b04a",smooth:"#2fbf8f",bumpy:"#e8a92a",side:"#d98cb7",vt:"#7ac4ee",unknown:"#77746d"};
function col(n){try{const v=getComputedStyle(document.documentElement).getPropertyValue("--"+n).trim();if(v)return v}catch(e){}return FB[n]||"#888"}
function bucket(b,l){b=String(b||"").toLowerCase();if(b==="vibrate"||b==="vt")return "vt";if(String(l)==="VT"&&b&&b!=="unknown"&&b!=="unmapped")return "vt";return (b==="smooth"||b==="bumpy"||b==="side")?b:"unknown"}
const WIN=60, SHAPE={smooth:"circle",bumpy:"diamond",side:"square",vt:"tri"};
const reduce=()=>{try{return matchMedia("(prefers-reduced-motion: reduce)").matches}catch(e){return false}};
// marker shapes differ by button as well as color, so the chart still reads without color vision
function shape(cx,kind,x,y,r){
  cx.beginPath();
  if(kind==="circle")cx.arc(x,y,r,0,7);
  else if(kind==="diamond"){cx.moveTo(x,y-r-1);cx.lineTo(x+r+1,y);cx.lineTo(x,y+r+1);cx.lineTo(x-r-1,y);cx.closePath()}
  else if(kind==="square"){cx.rect(x-r+.5,y-r+.5,2*r-1,2*r-1)}
  else{cx.moveTo(x,y-r);cx.lineTo(x+r+1,y+r);cx.lineTo(x-r-1,y+r);cx.closePath()}
  cx.fill();
}

function mount(el,opts){
  addCss();opts=opts||{};
  el.innerHTML=`<div class="lm">
    <div class="lm-head"><h3 title="Signal strength at 27.145 MHz, in dB. Each marker is a counted press. The dashed line is the radio noise floor.">Radio signal, last 60 s</h3><span class="lm-note" data-r="note" role="status">Waiting for the radio</span></div>
    <canvas aria-label="Signal level over the last 60 seconds, with a marker for each press" role="img"></canvas>
    <div class="lm-leg"><span class="circle" style="--c:var(--smooth)">Smooth</span><span class="diamond" style="--c:var(--bumpy)">Bumpy</span><span style="--c:var(--side)">Side</span><span class="tri" style="--c:var(--vt)">V/T</span><span class="dash" style="--c:var(--warn)">Noise floor</span></div>
  </div>`;
  const cv=el.querySelector("canvas"),cx=cv.getContext("2d"),note=el.querySelector('[data-r="note"]');
  let pts=[],marks=[],floor=null,offset=0,lastData=0,src=null,es=null,pollT=null,since=0,mode=opts.source||"sse",base=opts.base||"";
  let lo=-40,hi=-20,lastT=0,noteTxt="";
  function addLevels(arr){
    for(const p of arr||[]){const t=Array.isArray(p)?p[0]:p.t,d=Array.isArray(p)?p[1]:p.db;if(t==null||d==null)continue;pts.push({t:t,db:d});if(t>since)since=t}
    lastData=Date.now();
    const cut=Date.now()/1000+offset-WIN-5;while(pts.length&&pts[0].t<cut)pts.shift();
    if(opts.onData)opts.onData();
  }
  function press(p){
    if(!p||p.cal)return;const b=bucket(p.button!==undefined?p.button:p.b,p.level);
    let t=p.t_epoch;if(t==null){const d=Date.parse(p.ts);t=isNaN(d)?Date.now()/1000+offset:d/1000}
    if(marks.some(m=>m.ts===p.ts))return;
    marks.push({t:t,ts:p.ts,b:b});
  }
  function setFloor(f){if(f!=null)floor=f}
  function nowSrv(){return Date.now()/1000+offset}
  // y range follows the data: a few dB under the lowest reading, at least 20 dB tall, rounded to 5 dB, eased in about 240 ms
  function target(vis){
    let mn=Infinity,mx=-Infinity;
    for(const p of vis){if(p.db<mn)mn=p.db;if(p.db>mx)mx=p.db}
    if(floor!=null){mn=Math.min(mn,floor);mx=Math.max(mx,floor)}
    if(!isFinite(mn))return [lo,hi];
    let l=Math.floor((mn-5)/5)*5,h=Math.ceil((mx+3)/5)*5;
    if(h-l<20)h=l+20;
    return [l,h];
  }
  function draw(ts){
    const d=window.devicePixelRatio||1,W=cv.clientWidth,H=cv.clientHeight;if(!W)return;
    if(cv.width!==Math.round(W*d)||cv.height!==Math.round(H*d)){cv.width=Math.round(W*d);cv.height=Math.round(H*d)}
    cx.setTransform(d,0,0,d,0,0);cx.clearRect(0,0,W,H);
    const pad={l:38,r:72,t:26,b:22},pw=W-pad.l-pad.r,ph=H-pad.t-pad.b,now=nowSrv();
    const vis=pts.filter(p=>p.t>now-WIN-1);
    const tg=target(vis),dt=lastT?Math.min(.1,(ts-lastT)/1000):0;lastT=ts;
    if(reduce()||!dt){lo=tg[0];hi=tg[1]}else{const k=1-Math.exp(-dt/.08);lo+=(tg[0]-lo)*k;hi+=(tg[1]-hi)*k}
    const X=t=>pad.l+pw*(1-(now-t)/WIN),Y=db=>pad.t+ph*(1-(Math.max(lo,Math.min(hi,db))-lo)/(hi-lo));
    cx.font="12px Plex Sans, ui-sans-serif, sans-serif";cx.lineWidth=1;
    // ruled paper: horizontal dB lines (every 5 or 10 dB) and 10 s vertical lines
    const step=(hi-lo)<=30?5:10;
    cx.textAlign="right";cx.fillStyle=col("ink-3");cx.fillText("dB",pad.l-6,12);
    for(let db=Math.ceil(lo/step)*step;db<=hi;db+=step){const y=Math.round(Y(db))+.5;cx.strokeStyle=col("rule-2");cx.beginPath();cx.moveTo(pad.l,y);cx.lineTo(W-pad.r,y);cx.stroke();
      cx.fillStyle=col("ink-3");cx.textAlign="right";cx.fillText(db+"",pad.l-6,y+4)}
    for(let s=0;s<=WIN;s+=10){const x=Math.round(X(now-s))+.5;cx.strokeStyle=col("rule-2");cx.beginPath();cx.moveTo(x,pad.t);cx.lineTo(x,H-pad.b);cx.stroke();
      cx.fillStyle=col("ink-3");cx.textAlign=s===0?"right":"center";cx.fillText(s===0?"now":"-"+s+" s",x,H-6)}
    cx.strokeStyle=col("rule");cx.beginPath();cx.moveTo(pad.l,Math.round(H-pad.b)+.5);cx.lineTo(W-pad.r,Math.round(H-pad.b)+.5);cx.stroke();
    // press markers: a faint line down the chart, a shape (by button) at the top
    marks=marks.filter(m=>m.t>now-WIN-1);
    let n=0;
    for(const m of marks){
      const x=Math.round(X(m.t))+.5;if(x<pad.l||x>W-pad.r+1)continue;
      if(m.b==="unknown"){cx.strokeStyle=col("unknown");cx.lineWidth=2;cx.beginPath();cx.moveTo(x,pad.t-8);cx.lineTo(x,pad.t);cx.stroke();continue}
      n++;const c=col(m.b);
      cx.globalAlpha=.45;cx.strokeStyle=c;cx.lineWidth=2;cx.beginPath();cx.moveTo(x,pad.t-4);cx.lineTo(x,H-pad.b);cx.stroke();cx.globalAlpha=1;
      cx.fillStyle=c;shape(cx,SHAPE[m.b]||"circle",x,pad.t-9,5);
    }
    // signal line (breaks on gaps over 1.5 s)
    if(vis.length){
      cx.strokeStyle=col("ink-2");cx.lineWidth=1.6;cx.lineJoin="round";cx.beginPath();let prev=null;
      for(const p of vis){const x=X(p.t),y=Y(p.db);if(prev==null||p.t-prev>1.5)cx.moveTo(x,y);else cx.lineTo(x,y);prev=p.t}
      cx.stroke();
    }
    if(floor!=null){const y=Math.round(Y(floor))+.5;cx.setLineDash([4,4]);cx.strokeStyle=col("warn");cx.lineWidth=1;cx.beginPath();cx.moveTo(pad.l,y);cx.lineTo(W-pad.r,y);cx.stroke();cx.setLineDash([])}
    const alive=vis.length&&Date.now()-lastData<6000;
    if(alive){const last=vis[vis.length-1].db;cx.font="500 12px Plex Mono, ui-monospace, monospace";cx.textAlign="left";cx.fillStyle=col("ink");cx.fillText(last.toFixed(1)+" dB",W-pad.r+6,Math.round(Y(last))+4)}
    let t,on=false;
    if(!alive){t=mode==="poll"&&!base?"Pi not reachable":"No radio data"}
    else if(n===0){t="No presses in the last 60 s"}
    else{t=n+(n===1?" press":" presses")+" in the last 60 s";on=true}
    if(t!==noteTxt){noteTxt=t;note.textContent=t;note.classList.toggle("on",on)}
  }
  function loop(ts){draw(ts);requestAnimationFrame(loop)}
  requestAnimationFrame(loop);

  function stopSources(){if(es){es.close();es=null}if(pollT){clearTimeout(pollT);pollT=null}}
  function startSSE(){
    es=new EventSource((base||"")+"/events");
    es.addEventListener("hello",e=>{const s=JSON.parse(e.data);offset=(s.now||Date.now()/1000)-Date.now()/1000;pts=[];addLevels(s.levels||[]);for(const p of s.presses||[])press(p)});
    es.addEventListener("lvl",e=>{const m=JSON.parse(e.data),a=m.db||[],n=a.length,t0=Date.now()/1000+offset;addLevels(a.map((d,i)=>[t0-(n-1-i)*0.0655,d]))});
    es.addEventListener("press",e=>press(JSON.parse(e.data)));
    es.onerror=()=>{if(opts.onError)opts.onError()};
  }
  async function pollOnce(){
    let wait=700;
    try{
      if(base==null)throw new Error("no link");
      const r=await fetch((base||"")+"/api/levels?since="+since,{cache:"no-store"});if(!r.ok)throw new Error(r.status);
      const j=await r.json();offset=(j.now||Date.now()/1000)-Date.now()/1000;
      addLevels(j.levels||[]);setFloor(j.floor);
      if(opts.onPoll)opts.onPoll(j);
    }catch(e){wait=3000;if(opts.onError)opts.onError(e)}
    pollT=setTimeout(pollOnce,wait);
  }
  function start(){stopSources();if(mode==="sse")startSSE();else if(mode==="poll"&&base!=null)pollOnce()}
  start();
  return {addLevels,press,setFloor,
    setSource(kind,b){if(kind===mode&&b===base)return;mode=kind;base=b;pts=[];since=0;start()},
    get mode(){return mode}};
}
window.ECLLive={mount:mount};
})();
