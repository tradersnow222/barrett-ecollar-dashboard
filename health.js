// System health section, shared by the home dashboard (/health.js, data from /api/health) and the hosted page
// (health.js, data from health.json). Plain canvas, no libraries. Usage: ECLHealth.render(element, data)
(function(){
"use strict";
const CSS=`
.hl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:0 20px;margin:14px 0 22px;border-top:1px solid var(--rule,#dcd8cf)}
.hl-t{padding:9px 0;border-bottom:1px solid var(--rule-2,#ebe8e1);min-width:0}
.hl-t .l{font-size:13px;color:var(--ink-3,#6b6862)}
.hl-t .v{font-size:16px;font-weight:600;display:flex;align-items:center;gap:7px}
.hl-t .v::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--unknown,#a29e95);flex:none}
.hl-t.ok .v::before{background:var(--ok,#00734f)}.hl-t.warn .v::before{background:var(--warn,#8a5a00)}.hl-t.bad .v::before{background:var(--bad,#b3261e)}
.hl-t.warn .v{color:var(--warn,#8a5a00)}.hl-t.bad .v{color:var(--bad,#b3261e)}
.hl-t .s{font-size:12px;color:var(--ink-3,#6b6862);overflow-wrap:anywhere}
.hl-charts{display:grid;grid-template-columns:minmax(0,1fr);gap:24px 32px}
@media(min-width:860px){.hl-charts{grid-template-columns:repeat(2,minmax(0,1fr))}}
.hl-c{min-width:0}
.hl-c h3{margin:0;font-size:15px;font-weight:600}
.hl-c h3 small{display:block;font-size:13px;font-weight:400;color:var(--ink-3,#6b6862)}
.hl-c canvas{width:100%;height:160px;display:block;margin-top:10px}
.hl-note{font-size:13px;color:var(--ink-3,#6b6862);margin-top:6px;line-height:1.5}`;
const C=n=>{try{const v=getComputedStyle(document.documentElement).getPropertyValue("--"+n).trim();if(v)return v}catch(e){}return ({ink:"#1c1b19","ink-3":"#6b6862",rule:"#dcd8cf","rule-2":"#ebe8e1",paper:"#f6f4ef",ok:"#00734f",warn:"#8a5a00",bad:"#b3261e",unknown:"#a29e95"})[n]||"#888"};
function addCss(){if(document.getElementById("hl-css"))return;const s=document.createElement("style");s.id="hl-css";s.textContent=CSS;document.head.appendChild(s)}
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pt=(t,o)=>new Intl.DateTimeFormat("en-US",Object.assign({timeZone:"America/Los_Angeles"},o)).format(new Date(t*1000));
const hhmm=t=>pt(t,{hour:"numeric",minute:"2-digit"});
function ago(s){s=Math.max(0,Math.round(s));if(s<90)return s+" s ago";const m=Math.round(s/60);if(m<90)return m+" min ago";const h=Math.round(m/60);return h<48?h+" h ago":Math.round(h/24)+" days ago"}
function dur(s){if(s==null)return "-";const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return h>=24?Math.floor(h/24)+"d "+(h%24)+"h":h+"h "+m+"m"}
function setup(c){const d=window.devicePixelRatio||1,W=c.clientWidth||300,H=c.clientHeight||150;c.width=Math.round(W*d);c.height=Math.round(H*d);
  const cx=c.getContext("2d");cx.setTransform(d,0,0,d,0,0);cx.clearRect(0,0,W,H);cx.font="12px Plex Sans, ui-sans-serif, sans-serif";return {cx,W,H}}
const PAD={l:44,r:8,t:10,b:24};
// 3 or 4 nice ticks. zero=true keeps the axis starting at 0 (counts, hours); otherwise the range hugs the data (dB, which has no zero).
function ticksFor(lo,hi,zero){
  if(zero)lo=0;if(!(hi>lo))hi=lo+1;
  const raw=(hi-lo)/3;let step=1;
  outer:for(let p=0.01;p<=1e9;p*=10)for(const m of [1,2,2.5,5]){if(m*p>=raw){step=m*p;break outer}}
  const a=zero?0:Math.floor(lo/step)*step,z=Math.ceil(hi/step)*step,t=[];
  for(let v=a;v<=z+step/1e6;v+=step)t.push(Math.round(v*1000)/1000);
  return t;
}
function frame(cx,W,H,ticks,t0,t1,fmt){
  const lo=ticks[0],hi=ticks[ticks.length-1];cx.fillStyle=C("ink-3");cx.lineWidth=1;cx.textAlign="right";
  for(const v of ticks){const y=H-PAD.b-(H-PAD.t-PAD.b)*(v-lo)/(hi-lo);cx.strokeStyle=C(v===lo?"rule":"rule-2");cx.beginPath();cx.moveTo(PAD.l,Math.round(y)+.5);cx.lineTo(W-PAD.r,Math.round(y)+.5);cx.stroke();cx.fillText((fmt||(x=>String(x)))(v),PAD.l-8,y+4)}
  for(let i=0;i<=3;i++){cx.textAlign=i===0?"left":i===3?"right":"center";const t=t0+(t1-t0)*i/3;cx.fillText(t1-t0>3*86400?pt(t,{month:"short",day:"numeric"}):hhmm(t),PAD.l+(W-PAD.l-PAD.r)*i/3,H-6)}
}
function none(c,msg){const {cx,H}=setup(c);cx.fillStyle=C("ink-3");cx.textAlign="left";cx.fillText(msg,0,H/2)}
// solid line. opt.zero: axis starts at 0; opt.marks: reference lines (reboots)
function line(c,ts,vals,color,opt){
  opt=opt||{};const pts=ts.map((t,i)=>[t,vals[i]]).filter(p=>p[1]!=null);
  if(pts.length<2){none(c,"Not enough data yet");return}
  const {cx,W,H}=setup(c);
  const ticks=ticksFor(Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[1])),!!opt.zero),lo=ticks[0],hi=ticks[ticks.length-1];
  const t0=ts[0],t1=ts[ts.length-1]||t0+1;frame(cx,W,H,ticks,t0,t1,opt.fmt);
  const X=t=>PAD.l+(W-PAD.l-PAD.r)*(t-t0)/Math.max(1,t1-t0),Y=v=>H-PAD.b-(H-PAD.t-PAD.b)*(v-lo)/(hi-lo);
  if(opt.marks)for(const t of opt.marks){cx.strokeStyle=C("bad");cx.lineWidth=1;cx.beginPath();cx.moveTo(Math.round(X(t))+.5,PAD.t);cx.lineTo(Math.round(X(t))+.5,H-PAD.b);cx.stroke()}
  cx.strokeStyle=color;cx.lineWidth=2;cx.lineJoin="round";cx.lineCap="round";cx.beginPath();let prev=null;
  for(const [t,v] of pts){if(prev==null||t-prev>300)cx.moveTo(X(t),Y(v));else cx.lineTo(X(t),Y(v));prev=t}
  cx.stroke();
}
// stacked columns, one per hour; hours with nothing in them stay empty
function bars(c,ts,series,step,opt){
  opt=opt||{};if(!ts.length){none(c,"Not enough data yet");return}
  const {cx,W,H}=setup(c);
  const tot=ts.map((_,i)=>series.reduce((s,se)=>s+(se.v[i]||0),0)),ticks=ticksFor(0,Math.max(1,...tot),true),hi=ticks[ticks.length-1];
  const t0=ts[0],t1=ts[ts.length-1]+step;frame(cx,W,H,ticks,t0,t1,opt.fmt);
  const pw=W-PAD.l-PAD.r,span=Math.max(1,t1-t0),bw=Math.max(2,Math.min(18,pw*step/span-2)),Y=v=>H-PAD.b-(H-PAD.t-PAD.b)*v/hi;
  ts.forEach((t,i)=>{const x=PAD.l+pw*(t+step/2-t0)/span-bw/2;let y0=0;
    for(const se of series){const v=se.v[i]||0;if(!v)continue;cx.fillStyle=se.c;const yt=Y(y0+v),yb=Y(y0);cx.fillRect(x,yt,bw,Math.max(1,yb-yt));y0+=v}});
}
function strip(c,ts,net,inet,tun){
  const {cx,W,H}=setup(c);if(!ts.length)return;const t0=ts[0],t1=ts[ts.length-1]+60;cx.font="12px Plex Sans, ui-sans-serif, sans-serif";
  const X=t=>PAD.l+(W-PAD.l-PAD.r)*(t-t0)/Math.max(1,t1-t0);const K={home:C("ok"),hotspot:C("ink-3"),other:C("unknown"),none:C("rule")};
  const rowsY=[[18,"Wi-Fi"],[58,"Internet"],[98,"Live link"]];cx.textAlign="left";
  ts.forEach((t,i)=>{const x=X(t),w=Math.max(1,X(t+60)-x);
    cx.fillStyle=K[net[i]]||K.none;cx.fillRect(x,18,w,22);
    cx.fillStyle=inet[i]?C("ok"):C("bad");cx.fillRect(x,58,w,22);
    cx.fillStyle=tun[i]?C("ok"):C("bad");cx.fillRect(x,98,w,22);
    if(i&&t-ts[i-1]>180){cx.fillStyle=C("paper");cx.fillRect(X(ts[i-1]+60),10,x-X(ts[i-1]+60),118)}});
  cx.fillStyle=C("ink-3");cx.textAlign="left";for(const [y,l] of rowsY)cx.fillText(l,PAD.l,y-4);
  cx.fillStyle=C("ink-3");for(let i=0;i<=3;i++){cx.textAlign=i===0?"left":i===3?"right":"center";const t=t0+(t1-t0)*i/3;cx.fillText(hhmm(t),PAD.l+(W-PAD.l-PAD.r)*i/3,H-5)}
}
function tile(label,val,sub,cls){return '<div class="hl-t '+(cls||"")+'"><div class="l">'+esc(label)+'</div><div class="v">'+esc(val)+'</div><div class="s">'+esc(sub||"")+'</div></div>'}
function render(el,H){
  addCss();
  if(!H||!H.latest){el.innerHTML='<div class="hl-note">No health data yet. The Pi writes one row a minute once ecl-health.timer is running.</div>';return}
  const L=H.latest,age=Date.now()/1000-L.t,svc=L.svc||{};
  const svcBad=Object.entries(svc).filter(([k,v])=>v!=="active").map(([k,v])=>k.replace("svc_","")+" "+(v||"?"));
  const dec=H.minute.frames_decoded||[],unk=H.minute.frames_unknown||[];const sd=dec.reduce((a,b)=>a+(b||0),0),su=unk.reduce((a,b)=>a+(b||0),0);
  const temp=L.temp_c;
  let h='<div class="hl-grid">'+
    tile("Last health row",ago(age),pt(L.t,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})+" PT",age<180?"ok":"warn")+
    tile("CPU temp",temp!=null?temp+" °C":"-","",temp==null?"":temp<70?"ok":temp<80?"warn":"bad")+
    tile("Power",L.undervolt_now?"UNDER-VOLTAGE":(L.undervolt_boot?"low seen":"OK"),"flags "+(L.throttled||"-")+(L.undervolt_boot?", under-voltage since boot":""),L.undervolt_now?"bad":L.undervolt_boot?"warn":"ok")+
    tile("Uptime",dur(L.uptime_s),(L.restarts_boot||0)+" service restart"+(L.restarts_boot===1?"":"s")+" this boot",(L.restarts_boot||0)?"warn":"ok")+
    tile("Services",svcBad.length?svcBad.length+" not running":"all running",svcBad.join(", ")||"logger, dashboard, live link, sync",svcBad.length?"bad":"ok")+
    tile("Radio",L.sdr_present?"SDR plugged in":"SDR MISSING",L.noise_floor_db!=null?"noise floor "+L.noise_floor_db+" dB":"",L.sdr_present?"ok":"bad")+
    tile("Decoded (24 h)",(sd+su)?Math.round(100*sd/(sd+su))+"%":"-",sd+" decoded, "+su+" unknown",(sd+su)===0?"":sd/(sd+su)>=0.8?"ok":"warn")+
    tile("Network",L.net==="home"?"Home Wi-Fi":L.net==="hotspot"?"Phone hotspot":L.net==="other"?"Other Wi-Fi":"No Wi-Fi",[L.internet?"internet OK":"no internet"].filter(Boolean).join(" · "),L.internet?"ok":"bad")+
    tile("Live link",L.tunnel_ok?"reachable":(L.tunnel_up?"not reachable":"down"),"sync: "+(L.mirror||"-"),L.tunnel_ok?"ok":"warn")+
    tile("Load / memory / disk",(L.load1!=null?L.load1:"-")+"",(L.mem_avail_mb||"-")+" MB free RAM · "+(L.disk_free_mb!=null?(L.disk_free_mb/1000).toFixed(1):"-")+" GB free disk","")+
    tile("Clock",L.clock==="yes"?"synced":"NOT synced","boot "+(L.boot||"-"),L.clock==="yes"?"ok":"warn")+
  '</div><div class="hl-charts">'+
    '<div class="hl-c"><h3>CPU temperature<small data-s="temp"></small></h3><canvas data-c="temp"></canvas></div>'+
    '<div class="hl-c"><h3>Power dips<small data-s="uv"></small></h3><canvas data-c="uv"></canvas></div>'+
    '<div class="hl-c"><h3>Radio noise floor<small data-s="noise"></small></h3><canvas data-c="noise"></canvas></div>'+
    '<div class="hl-c"><h3>Frames decoded vs unknown<small data-s="dec"></small></h3><canvas data-c="dec"></canvas><div class="hl-leg"><span style="--c:var(--ok)">decoded</span><span style="--c:var(--unknown)">unknown</span></div></div>'+
    '<div class="hl-c"><h3>Connectivity<small data-s="net">Last 24 h, blank = Pi off</small></h3><canvas data-c="net"></canvas><div class="hl-leg"><span style="--c:var(--ok)">home Wi-Fi / up</span><span style="--c:var(--ink-3)">phone hotspot</span><span style="--c:var(--rule)">no Wi-Fi</span><span style="--c:var(--bad)">down</span></div></div>'+
    '<div class="hl-c"><h3>Uptime and restarts<small data-s="up"></small></h3><canvas data-c="up"></canvas><div class="hl-note" data-c="boots"></div></div>'+
  '</div>';
  el.innerHTML=h;
  const M=H.minute,HR=H.hourly,q=k=>el.querySelector('canvas[data-c="'+k+'"]'),sub=(k,t)=>{const e=el.querySelector('[data-s="'+k+'"]');if(e)e.textContent=t};
  const fin=a=>(a||[]).filter(v=>v!=null),mx=a=>a.length?Math.max(...a):null,mn=a=>a.length?Math.min(...a):null;
  const tv=fin(M.temp_c);line(q("temp"),M.t,M.temp_c,C("ink"),{zero:true});
  sub("temp",tv.length?"Now "+tv[tv.length-1]+" °C, peak "+mx(tv)+" °C in 24 h":"No readings yet");
  const dips=(HR.undervolt_min||[]).reduce((a,b)=>a+(b||0),0),uvBox=q("uv");
  if(dips>0){bars(uvBox,HR.t||[],[{v:HR.undervolt_min||[],c:C("bad")}],3600);sub("uv",dips+" under-voltage minute"+(dips===1?"":"s")+" in 14 days. Try a 2.5 A or stronger supply.")}
  else{const {cx,H:hh}=setup(uvBox);cx.fillStyle=C("ok");cx.font="500 28px Plex Mono, ui-monospace, monospace";cx.textAlign="left";cx.fillText("0 dips",0,hh/2);cx.fillStyle=C("ink-3");cx.font="14px Plex Sans, ui-sans-serif, sans-serif";cx.fillText("The power supply has held steady for 14 days",0,hh/2+26);sub("uv","None in the last 14 days")}
  const nv=fin(M.noise_floor_db);line(q("noise"),M.t,M.noise_floor_db,C("ink"));
  sub("noise",nv.length?"Now "+nv[nv.length-1]+" dB, range "+mn(nv)+" to "+mx(nv)+" dB":"No readings yet");
  bars(q("dec"),HR.t||[],[{v:HR.decoded||[],c:C("ok")},{v:HR.unknown||[],c:C("unknown")}],3600);
  const hd=(HR.decoded||[]).reduce((a,b)=>a+(b||0),0),hu=(HR.unknown||[]).reduce((a,b)=>a+(b||0),0);
  sub("dec",(hd+hu)?Math.round(100*hd/(hd+hu))+"% decoded, "+hu+" unknown of "+(hd+hu)+" frames":"No frames yet");
  strip(q("net"),M.t,M.net,M.internet,M.tunnel_ok);
  const marks=M.t.filter((t,i)=>(M.restarts[i]||0)>0||(i>0&&M.uptime_s[i]!=null&&M.uptime_s[i-1]!=null&&M.uptime_s[i]<M.uptime_s[i-1]));
  line(q("up"),M.t,M.uptime_s.map(v=>v==null?null:v/3600),C("ink"),{zero:true,marks:marks,fmt:v=>v+" h"});
  sub("up","Up "+dur(L.uptime_s)+", "+marks.length+" restart"+(marks.length===1?"":"s")+" in 24 h");
  el.querySelector('[data-c="boots"]').textContent=marks.length?"Red lines mark a reboot or service restart. Boots: "+(H.boots||[]).slice(-5).map(b=>b.first.slice(5,16).replace("T"," ")).join(", "):"";
}
window.ECLHealth={render:render};
})();
