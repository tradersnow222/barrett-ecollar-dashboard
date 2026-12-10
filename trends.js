// Trainer trends, shared by the hosted page and the home dashboard (no libraries, plain SVG).
//   const T = ECLTrends.mount(element, {externalIntensity:true});
//   T.update(presses, burstGapS); T.setIntensity(f)   // f: "all" | "Puppy" | "Regular" | "Stubborn" | ""
//   ECLTrends.today(presses, f, gap) -> {Matt, E, total, bursts, inBurst, pct}   (counted presses today, Pacific)
//   ECLTrends.color("matt")  -> resolved CSS color from theme.css (falls back to Okabe-Ito defaults)
// presses: [{ts, t_ms, button, level, trainer, intensity, unknown}] (unknown frames and calibration rows are ignored).
// Trainer toggle: Matt / E / Both. "Both" adds a muted Combined series.
// Chart rules (Few / Datawrapper): composition = sorted horizontal bars of totals with value labels at the bar ends;
// time = ONE column chart per active session (gaps over 30 min start a new one, empty hours are skipped; per day from 3 days);
// solid marks only, light gridlines, y from zero with 3 to 4 nice ticks, x labels thinned so they never overlap,
// a short title with a one-line takeaway under it. ECLTrends.hbars() is also used by the pages for their own bar charts.
(function(){
"use strict";
const CSS=`
.tr-bar{display:flex;gap:8px 16px;flex-wrap:wrap;align-items:center;margin:16px 0 0}
.tr-bar .lab{font-size:13px;color:var(--ink-3,#6b6862)}
.tr-charts{display:grid;grid-template-columns:minmax(0,1fr);gap:32px 40px;margin-top:20px}
@media(min-width:860px){.tr-charts{grid-template-columns:repeat(2,minmax(0,1fr))}}
.tr-c{min-width:0}
.tr-note{font-size:13px;color:var(--ink-3,#6b6862);margin-top:14px;line-height:1.5}
.tr-note:empty{display:none}
.tr-big{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px;padding:28px 0 8px}
.tr-big b{font:500 52px/1 var(--mono,monospace);letter-spacing:-.02em;color:var(--ink,#1c1b19)}
.tr-big span{font-size:14px;color:var(--ink-3,#6b6862)}
.tr-refresh{animation:ecl-fade 220ms cubic-bezier(.2,0,0,1)}
.hb{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:8px 12px;margin-top:12px;align-items:center}
.hr{display:contents}
.hl{font-size:14px;color:var(--ink-2,#4e4c47);white-space:nowrap}
.ht{position:relative;height:18px;min-width:0}
.hbar{position:absolute;left:0;top:1px;bottom:1px;width:calc((100% - var(--r,56px))*var(--f));min-width:2px;background:var(--c);border-radius:2px;transition:width 220ms cubic-bezier(.2,0,0,1)}
.hv{position:absolute;top:0;left:calc((100% - var(--r,56px))*var(--f) + 8px);font:500 13px/18px var(--mono,monospace);color:var(--ink-2,#4e4c47);white-space:nowrap;font-variant-numeric:tabular-nums}
.hr.zero .hbar{display:none}
.hr.top .hv{color:var(--ink,#1c1b19)}
.hb-empty{font-size:14px;color:var(--ink-3,#6b6862);padding:24px 0}
.hmore{margin-top:8px;font:inherit;font-size:13px;color:var(--ink-2,#4e4c47);background:transparent;border:1px solid var(--rule,#dcd8cf);border-radius:8px;padding:4px 12px;min-height:30px;cursor:pointer}
@media (prefers-reduced-motion:reduce){.hbar{transition:none}}
.td-dials{display:grid;grid-template-columns:minmax(0,1fr);gap:8px 32px;margin-top:12px;max-width:760px}
@media(min-width:600px){.td-dials{grid-template-columns:repeat(2,minmax(0,1fr))}}
.td-d{min-width:0;display:flex;flex-direction:column;align-items:center}
.td-title{margin:18px 0 0;font-size:40px;line-height:1.1;font-weight:600;letter-spacing:-.02em}
.td-title.matt{color:var(--dial-matt,#6cc46a)}.td-title.te{color:var(--dial-te,#3fc9c9)}
@media(min-width:600px){.td-title{font-size:48px}}
.td-dial{width:100%;max-width:400px;height:auto;display:block}
.td-legend{display:flex;flex-wrap:wrap;align-items:center;gap:6px 18px;margin-top:6px;font-size:13px;color:var(--ink-2,#4e4c47)}
.td-lg{display:inline-flex;align-items:center;gap:6px}
.td-bline{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:4px 8px;margin:-4px 0 0;font-size:13px;color:var(--ink-2,#4e4c47)}.td-bline b{font-weight:500;font-family:var(--mono,"Plex Mono",ui-monospace,monospace);color:var(--ink,#1c1b19)}.td-dotsep{color:var(--ink-3,#6b6862)}
.td-segwrap{display:flex;justify-content:flex-start;margin-top:12px}
.td-seg{display:inline-flex}
.td-seg button{min-width:88px}
.td-cnt-in{fill:#10151b}
:root[data-theme="light"] .td-cnt-in{fill:#fffdf9}`;
function addCss(){if(document.getElementById("tr-css"))return;const s=document.createElement("style");s.id="tr-css";s.textContent=CSS;document.head.appendChild(s)}
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const FALLBACK={matt:"#0072b2",te:"#c45500",combined:"#6b6862",smooth:"#009e73",bumpy:"#e69f00",side:"#cc79a7",vt:"#56b4e9",
  unknown:"#a29e95",puppy:"#7b76b8",regular:"#5b3f9a",stubborn:"#33006b",ink:"#1c1b19","ink-2":"#4e4c47","ink-3":"#6b6862",rule:"#dcd8cf","rule-2":"#ebe8e1",paper:"#f6f4ef"};
function color(name){
  try{const v=getComputedStyle(document.documentElement).getPropertyValue("--"+name).trim();if(v)return v}catch(e){}
  return FALLBACK[name]||"#888";
}
const BN={smooth:"Smooth",bumpy:"Bumpy",side:"Side",vt:"V/T"};
const BUTTONS=["smooth","bumpy","side","vt"];
const INT=["Puppy","Regular","Stubborn"];
const TRAINERS=["Matt","E"];
function bucket(b,l){if(b==="vibrate"||b==="vt")return "vt";if(String(l)==="VT"&&b&&b!=="unknown"&&b!=="unmapped")return "vt";return (b==="smooth"||b==="bumpy"||b==="side")?b:"unknown"}
function tname(t){t=String(t||"").trim().toLowerCase();if(t===("E"+"lisa").toLowerCase()||t==="e")t="e";return TRAINERS.find(x=>x.toLowerCase()===t)||"Unknown trainer"}
function mname(m){m=String(m||"").trim().toLowerCase();return INT.find(x=>x.toLowerCase()===m)||""}
function ptToday(){try{return new Intl.DateTimeFormat("en-CA",{timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())}catch(e){return ""}}
// counted presses (no unknowns, no calibration), normalized, time ordered, with rapid-repeat bursts marked within the given list
function normalize(list,gap){
  const all=(list||[]).filter(p=>!p.unknown&&!p.cal&&p.ts).map(p=>{const b=bucket(p.button!==undefined?p.button:p.b,p.level);
    const t=p.t_ms!=null?p.t_ms:Date.parse(p.ts);
    return {ts:p.ts,t_ms:t,day:p.ts.slice(0,10),hour:parseInt(p.ts.slice(11,13),10),b:b,level:b==="vt"?"VT":String(p.level==null?"":p.level),
      trainer:tname(p.trainer),intensity:mname(p.intensity),unknown:b==="unknown",in_burst:false}}).filter(p=>!p.unknown&&!isNaN(p.t_ms)).sort((a,b)=>a.t_ms-b.t_ms);
  return all;
}
function markBursts(P,gap){
  let cur=[];const close=()=>{if(cur.length>=2)for(const q of cur)q.in_burst=true;cur=[]};
  for(const p of P){p.in_burst=false}
  for(const p of P){if(cur.length&&(p.t_ms-cur[cur.length-1].t_ms)/1000<=gap)cur.push(p);else{close();cur=[p]}}
  close();let n=0,prev=null;for(const p of P){if(p.in_burst&&!(prev&&prev.in_burst&&(p.t_ms-prev.t_ms)/1000<=gap))n++;prev=p}
  return n;
}
function today(list,f,gap){
  gap=gap||3;const d=ptToday();
  const P=normalize(list).filter(p=>p.day===d&&(f==null||f==="all"||(f===""||f==="none"?!p.intensity:p.intensity===f)));
  const bursts=markBursts(P,gap), inB=P.filter(p=>p.in_burst).length;
  return {Matt:P.filter(p=>p.trainer==="Matt").length,E:P.filter(p=>p.trainer==="E").length,total:P.length,bursts:bursts,inBurst:inB,pct:P.length?Math.round(inB/P.length*100):null};
}


// ---------- shared pieces ----------
const PT=o=>new Intl.DateTimeFormat("en-US",Object.assign({timeZone:"America/Los_Angeles"},o));
const F_TIME=PT({hour:"numeric",minute:"2-digit"}), F_DAY=PT({month:"short",day:"numeric"});
const tm=ms=>F_TIME.format(new Date(ms)), dy=ms=>F_DAY.format(new Date(ms));
const SESSION_GAP_S=1800;
const FONT='font-family="Plex Sans, ui-sans-serif, sans-serif"', MONO='font-family="Plex Mono, ui-monospace, monospace"';
function niceTicks(mx){
  if(!(mx>0))return [0,1];
  for(let p=1;p<=1e9;p*=10)for(const m of [1,2,5]){const st=m*p;if(Math.ceil(mx/st)<=3){const n=Math.ceil(mx/st);return Array.from({length:n+1},(_,i)=>i*st)}}
  return [0,mx];
}
// Sorted horizontal bars of totals with the value at the bar end. items: [{label,value,color?,text?}]
// o: {hi: color of the top bar, base: color of the others, topN: show N then an "All N" toggle, key: id for the toggle, reserve: px kept free for the value}
const HOPEN=new Set();
function hbars(el,items,o){
  o=o||{};items=(items||[]).slice();if(!o.keepOrder)items.sort((a,b)=>b.value-a.value||(a.label<b.label?-1:1));
  const topN=o.topN||0,key=o.key||"",open=HOPEN.has(key);
  const sig=JSON.stringify([items.map(i=>[i.label,i.value,i.color,i.text]),o.hi,o.base,topN,key,open,o.reserve]);
  if(el.__sig===sig)return;el.__sig=sig;
  if(!items.length){el.innerHTML='<div class="hb-empty">'+esc(o.empty||"No counted presses for this selection")+'</div>';return}
  const mx=Math.max(1,...items.map(i=>i.value));
  let h='<div class="hb" style="--r:'+(o.reserve||56)+'px">';
  items.forEach((it,i)=>{
    const more=topN&&i>=topN, c=it.color||(i===0&&o.hi?o.hi:(o.base||"var(--ink-3)"));
    h+='<div class="hr'+(i===0?" top":"")+(it.value?"":" zero")+'"'+(more&&!open?" hidden":"")+' style="--f:'+(it.value/mx).toFixed(3)+';--c:'+c+'"><span class="hl">'+esc(it.label)+'</span><span class="ht"><i class="hbar"></i><b class="hv">'+esc(it.text!=null?it.text:it.value)+'</b></span></div>';
  });
  h+='</div>';
  if(topN&&items.length>topN)h+='<button type="button" class="hmore" aria-expanded="'+open+'">'+(open?"Top "+topN:"All "+items.length)+'</button>';
  el.innerHTML=h;
  const b=el.querySelector(".hmore");
  if(b)b.addEventListener("click",()=>{if(HOPEN.has(key))HOPEN.delete(key);else HOPEN.add(key);el.__sig=null;hbars(el,items,Object.assign({},o,{keepOrder:true}))});
}
// group counted presses into active sessions (gap over 30 min starts a new one); from 3 days of data, one group per active day
function groupsOf(P){
  const days=[...new Set(P.map(p=>p.day))].sort();
  const sess=[];let cur=null;
  for(const p of P){if(!cur||(p.t_ms-cur.end)/1000>SESSION_GAP_S){cur={start:p.t_ms,end:p.t_ms,rows:[]};sess.push(cur)}cur.end=p.t_ms;cur.rows.push(p)}
  if(days.length>=3||sess.length>14){
    return {unit:"day",groups:days.map(d=>{const r=P.filter(p=>p.day===d);return {start:r[0].t_ms,end:r[r.length-1].t_ms,rows:r}})};
  }
  return {unit:"session",groups:sess};
}

// ---------- Today: one dial per trainer, shaped like the remote's dial ----------
// list: the page's press list (already filtered by collar mode if the page has a filter). Only counted presses of today (Pacific).
// Dial: an instrument-style gauge. A fixed-width arc track is split into 7 equal segments in dial order (level 1 lower left to level 7 lower right).
// Each segment is filled with the trainer's hue, dim for rarely used levels and bright for the most used. A needle points at the most-used level.
// Under each dial, one line gives the button split (Smooth, Bumpy, Side, V/T) with small color markers.
const LEVELS=["1","2","3","4","5","6","7","VT"];
const SHP={smooth:"circle",bumpy:"diamond",side:"square",vt:"tri"};
function todayByTrainer(list,range){
  const d=ptToday(),out={};
  for(const t of TRAINERS)out[t]={total:0,levels:{},buttons:{},lb:{},presses:[]};
  for(const p of normalize(list)){
    if(range!=="all"&&p.day!==d)continue;
    const o=out[p.trainer];if(!o)continue;
    o.total++;o.presses.push(p);
    const l=p.b==="vt"?"VT":(p.level||"?");
    o.levels[l]=(o.levels[l]||0)+1;o.buttons[p.b]=(o.buttons[p.b]||0)+1;
    (o.lb[l]=o.lb[l]||{});o.lb[l][p.b]=(o.lb[l][p.b]||0)+1;
  }
  return out;
}
const D2R=Math.PI/180;
function pol(cx,cy,r,deg){const a=deg*D2R;return [cx+r*Math.sin(a),cy-r*Math.cos(a)]}
function sectorPath(cx,cy,r0,r1,a0,a1){
  const p=(r,a)=>pol(cx,cy,r,a).map(v=>v.toFixed(2)).join(" ");
  const big=(a1-a0)>180?1:0;   // spans over half a turn need the large-arc flag
  return "M"+p(r0,a0)+" L"+p(r1,a0)+" A"+r1+" "+r1+" 0 "+big+" 1 "+p(r1,a1)+" L"+p(r0,a1)+" A"+r0+" "+r0+" 0 "+big+" 0 "+p(r0,a0)+" Z";
}
function svgShape(kind,x,y,r,fill,extra){
  x=+x.toFixed(1);y=+y.toFixed(1);const st=' fill="'+fill+'"'+(extra||"");
  if(kind==="diamond")return '<path d="M'+x+' '+(y-r-1)+' L'+(x+r+1)+' '+y+' L'+x+' '+(y+r+1)+' L'+(x-r-1)+' '+y+' Z"'+st+'/>';
  if(kind==="square")return '<rect x="'+(x-r+.5)+'" y="'+(y-r+.5)+'" width="'+(2*r-1)+'" height="'+(2*r-1)+'"'+st+'/>';
  if(kind==="tri")return '<path d="M'+x+' '+(y-r)+' L'+(x+r+1)+' '+(y+r)+' L'+(x-r-1)+' '+(y+r)+' Z"'+st+'/>';
  return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'"'+st+'/>';
}
const BTN3=["smooth","bumpy","side"];
let RANGE_WORD="today";
// One dial, drawn like an instrument gauge: a fixed-width arc track split into 7 equal segments (levels 1 to 7).
// Each segment is filled with the trainer's hue, from dim (rarely used) to bright (most used). A thin needle from a
// center hub points at the most-used level. The total sits below the hub.
function dialSvg(t,o,maxSeg){
  const W=410,H=356,cx=205,cy=178,R0=72,R1=112,START=-135,SPAN=270,N=7,step=SPAN/N,GAP=2.2;
  const hue=color(t==="Matt"?"dial-matt":"dial-te");
  const ink=color("ink"),ink2=color("ink-2"),ink3=color("ink-3"),rule=color("rule");
  const empty=!o.total;
  let s='<svg class="td-dial" viewBox="0 0 '+W+' '+H+'" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+esc(t)+': '+(empty?"no presses "+RANGE_WORD:o.total+" presses by dial level")+'">';
  s+='<circle cx="'+cx+'" cy="'+cy+'" r="'+(R0-8)+'" fill="none" stroke="'+rule+'" stroke-width="1.2"/>';
  for(let i=0;i<N;i++){
    const lv=String(i+1),a0=START+i*step+GAP/2,a1=START+(i+1)*step-GAP/2,am=(a0+a1)/2,cnt=o.levels[lv]||0;
    s+='<path d="'+sectorPath(cx,cy,R0,R1,a0,a1)+'" fill="'+hue+'" fill-opacity=".13"/>';
    if(cnt>0){
      const u=cnt/maxSeg;
      s+='<path d="'+sectorPath(cx,cy,R0,R1,a0,a1)+'" fill="'+hue+'" fill-opacity="'+(0.28+0.72*Math.pow(u,0.8)).toFixed(3)+'"><title>Level '+lv+': '+cnt+'</title></path>';
    }
    const q0=pol(cx,cy,R1+3,am),q1=pol(cx,cy,R1+8,am),ql=pol(cx,cy,R1+19,am);
    s+='<line x1="'+q0[0].toFixed(1)+'" y1="'+q0[1].toFixed(1)+'" x2="'+q1[0].toFixed(1)+'" y2="'+q1[1].toFixed(1)+'" stroke="'+ink3+'" stroke-width="1.2"/>';
    s+='<text x="'+ql[0].toFixed(1)+'" y="'+(ql[1]+6).toFixed(1)+'" text-anchor="middle" fill="'+(cnt?ink:ink3)+'" font-size="17" font-weight="'+(cnt?"600":"400")+'" '+MONO+'>'+lv+'</text>';
    // share of this trainer's presses in the current view (Today or All time), whole percent; hidden when it rounds to 0.
    // It starts just outside the level number and grows outward along the same radial line, so it never overlaps the number.
    const pct=o.total?Math.round(cnt/o.total*100):0;
    if(pct>0){
      const rr=R1+30,qc=pol(cx,cy,rr,am),sx=Math.sin(am*D2R),cyy=-Math.cos(am*D2R);
      const anc=sx>0.35?"start":sx<-0.35?"end":"middle";
      const dy=anc!=="middle"?4:(cyy<0?0:9);
      s+='<text class="td-pct" x="'+qc[0].toFixed(1)+'" y="'+(qc[1]+dy).toFixed(1)+'" text-anchor="'+anc+'" fill="'+ink2+'" font-size="12" '+MONO+'>'+pct+'%</text>';
    }
  }
  if(!empty){
    let best=1,bv=-1;
    for(let i=1;i<=N;i++){const c=o.levels[String(i)]||0;if(c>bv){bv=c;best=i}}
    const an=START+(best-.5)*step,tip=pol(cx,cy,R0-12,an),bl=pol(cx,cy,-14,an);
    const w1=pol(cx,cy,3.2,an+90),w2=pol(cx,cy,3.2,an-90);
    const f=p=>p.map(v=>v.toFixed(1)).join(" ");
    s+='<path d="M'+f(w1)+' L'+f(tip)+' L'+f(w2)+' L'+f(bl)+' Z" fill="'+ink+'"/>';
  }
  s+='<circle cx="'+cx+'" cy="'+cy+'" r="7" fill="'+ink+'"/><circle cx="'+cx+'" cy="'+cy+'" r="3" fill="'+color("bg")+'"/>';
  if(empty)s+='<text x="'+cx+'" y="'+(cy+34)+'" text-anchor="middle" fill="'+ink3+'" font-size="14" '+FONT+'>No presses '+RANGE_WORD+'</text>';
  else{
    s+='<text x="'+cx+'" y="'+(cy+44)+'" text-anchor="middle" fill="'+ink+'" font-size="34" font-weight="500" '+MONO+'>'+o.total+'</text>';
    s+='<text x="'+cx+'" y="'+(cy+62)+'" text-anchor="middle" fill="'+ink3+'" font-size="12" '+FONT+'>press'+(o.total===1?"":"es")+'</text>';
  }
  return s+'</svg>';
}
let TD_RANGE="today";
function levelCols(el,list){
  addCss();
  el.__list=list;
  const T=todayByTrainer(list,TD_RANGE);RANGE_WORD=TD_RANGE==="all"?"yet":"today";
  const wpx=Math.round(el.clientWidth||640);
  const sig=JSON.stringify([TD_RANGE,TRAINERS.map(t=>[T[t].total,T[t].lb,T[t].presses.length]),wpx,color("smooth"),color("matt")]);
  if(el.__sig2===sig&&el.querySelector(".td-seg"))return;el.__sig2=sig;
  const maxSeg=Math.max(1,...TRAINERS.flatMap(t=>["1","2","3","4","5","6","7"].map(l=>T[t].levels[l]||0)));
  const seg='<div class="td-segwrap"><div class="seg small td-seg" role="group" aria-label="Time range"><button type="button" data-r="today"'+(TD_RANGE==="today"?' class="on" aria-pressed="true"':' aria-pressed="false"')+'>Today</button><button type="button" data-r="all"'+(TD_RANGE==="all"?' class="on" aria-pressed="true"':' aria-pressed="false"')+'>All time</button></div></div>';
  let h=seg+'<div class="td-dials">'+TRAINERS.map(t=>{
    const o=T[t];
    const line='<div class="td-bline">'+BUTTONS.map((b,i)=>(i?'<span class="td-dotsep">&#183;</span>':'')+'<span class="td-lg"><svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true">'+svgShape(SHP[b],7,7,4.5,color(b))+'</svg>'+BN[b]+' <b>'+(o.buttons[b]||0)+'</b></span>').join("")+'</div>';
    return '<div class="td-d"><h3 class="td-title '+(t==="Matt"?"matt":"te")+'">'+esc(t)+'</h3>'+dialSvg(t,o,maxSeg)+line+'</div>';
  }).join("")+'</div>';
  el.innerHTML=h;
  el.querySelector(".td-seg").addEventListener("click",e=>{const b=e.target.closest("button");if(!b||b.dataset.r===TD_RANGE)return;TD_RANGE=b.dataset.r;el.__sig2=null;levelCols(el,el.__list)});
}

function mount(el,opts){
  addCss();opts=opts||{};
  let INTEN="all", WHO="Both", DATA=[], GAP=3, lastKey="";
  const BLOCK=(t,g,extra)=>`<div class="tr-c"><h4><span data-t="${t}"></span><small data-u="${t}"></small></h4><div data-g="${g||t}"></div>${extra||""}</div>`;
  el.innerHTML=`<div class="tr-bar"><span class="lab">Trainer</span>
      <div class="seg small" role="group" aria-label="Show trainer" data-k="who">
        <button type="button" data-t="Matt">Matt</button><button type="button" data-t="E">E</button>
        <button type="button" data-t="Both" class="on">Both</button></div></div>
  <div class="tr-charts">
    ${BLOCK("sess","sess",'<div class="tr-leg" data-l="sess"></div>')}
    ${BLOCK("rate")}
    ${BLOCK("levels")}
    ${BLOCK("buttons")}
  </div>
  <div class="tr-note" data-g="note"></div>`;
  const q=s=>el.querySelector(s);
  q('[data-k="who"]').addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;WHO=b.dataset.t;syncTabs();draw(true,true)});
  function syncTabs(){
    el.querySelectorAll('[data-k="who"] button').forEach(b=>{const on=b.dataset.t===WHO;b.classList.toggle("on",on);b.setAttribute("aria-pressed",on)});
  }
  syncTabs();
  const keepInt=p=>INTEN==="all"||(INTEN===""?!p.intensity:p.intensity===INTEN);
  const TC=n=>color(n==="Matt"?"matt":n==="E"?"te":"ink");
  const widthOf=g=>{const e=q('[data-g="'+g+'"]');const w=e&&e.clientWidth;return Math.round(Math.max(280,Math.min(760,w||520)))};
  function setText(g,title,unit,tip){const t=q('[data-t="'+g+'"]'),u=q('[data-u="'+g+'"]');if(t&&title!=null)t.textContent=title;if(u&&unit!=null)u.textContent=unit;if(t&&tip!=null){const h=t.closest("h4");if(h)h.title=tip}}
  function legend(g,items){const l=q('[data-l="'+g+'"]');if(l)l.innerHTML=items.map(i=>`<span style="--c:${i.color}">${esc(i.name)}</span>`).join("")}
  function msg(g,txt){q('[data-g="'+g+'"]').innerHTML=`<div class="hb-empty">${esc(txt)}</div>`}
  // one column chart: cols [{parts:[{v,color}],total,l1,l2,tip,dim}]; y from zero, 3 to 4 nice ticks, labels thinned so none overlap
  function columns(g,cols,o){
    o=o||{};const W=widthOf(g),H=210,two=cols.some(c=>c.l2);
    const pad={l:40,r:8,t:22,b:two?44:28},pw=W-pad.l-pad.r,ph=H-pad.t-pad.b;
    const ticks=o.ticks||niceTicks(Math.max(...cols.map(c=>c.total))),hi=ticks[ticks.length-1]||1;
    const Y=v=>pad.t+ph*(1-v/hi),ink3=color("ink-3"),n=cols.length,cw=pw/n,bw=Math.min(56,Math.max(6,cw*0.62));
    let s=`<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg" ${FONT} role="img" aria-label="${esc(o.label||"")}" style="max-width:100%;height:auto">`;
    for(const t of ticks){const y=Y(t).toFixed(1);
      s+=`<line x1="${pad.l}" x2="${W-pad.r}" y1="${y}" y2="${y}" stroke="${color(t===0?"rule":"rule-2")}" stroke-width="1"/><text x="${pad.l-8}" y="${(Y(t)+4).toFixed(1)}" text-anchor="end" fill="${ink3}" font-size="12">${o.fmt?o.fmt(t):t}</text>`}
    const every=Math.max(1,Math.ceil(56/cw));let lastDay="";
    cols.forEach((c,i)=>{
      const cx=pad.l+cw*(i+.5);let y0=0;
      s+=`<g><title>${esc(c.tip||"")}</title>`;
      for(const p of c.parts){if(!(p.v>0))continue;const y=Y(y0+p.v),h=Y(y0)-y;
        s+=`<rect x="${(cx-bw/2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1,h).toFixed(1)}" rx="1.5" fill="${p.color}"${c.dim?' fill-opacity=".45"':""}/>`;y0+=p.v}
      s+=`</g>`;
      if(cw>=34||c.total===Math.max(...cols.map(x=>x.total)))s+=`<text x="${cx.toFixed(1)}" y="${(Y(c.total)-6).toFixed(1)}" text-anchor="middle" fill="${color("ink-2")}" font-size="12" ${MONO}>${o.fmt?o.fmt(c.total):c.total}</text>`;
      if(i%every===0){
        s+=`<text x="${cx.toFixed(1)}" y="${H-pad.b+16}" text-anchor="middle" fill="${ink3}" font-size="12">${esc(c.l1)}</text>`;
        if(c.l2&&c.l2!==lastDay){lastDay=c.l2;s+=`<text x="${cx.toFixed(1)}" y="${H-pad.b+31}" text-anchor="middle" fill="${ink3}" font-size="12">${esc(c.l2)}</text>`}
      }
    });
    q('[data-g="'+g+'"]').innerHTML=s+"</svg>";
  }
  function draw(force,anim){
    const key=JSON.stringify([INTEN,WHO,DATA.length,DATA.length?DATA[DATA.length-1].ts:"",window.innerWidth]);
    if(!force&&key===lastKey)return;lastKey=key;
    const all=normalize(DATA);markBursts(all,GAP);
    const noInt=!all.some(p=>!p.intensity);
    document.querySelectorAll('.vsint button[data-f=""]').forEach(b=>b.hidden=noInt);
    const P=all.filter(keepInt);markBursts(P,GAP);   // bursts recomputed within the selected mode, same as the page
    const who=WHO==="Both"?TRAINERS:[WHO];
    const sel=P.filter(p=>who.includes(p.trainer));
    const G=groupsOf(P),unit=G.unit;
    const cols=G.groups.map(g=>{
      const cnt={};for(const t of TRAINERS)cnt[t]=g.rows.filter(p=>p.trainer===t).length;
      const rows=g.rows.filter(p=>who.includes(p.trainer)),n=rows.length,b=rows.filter(p=>p.in_burst).length;
      const full=unit==="day"?dy(g.start):dy(g.start)+" "+tm(g.start);
      const parts=who.map(t=>({v:cnt[t],color:TC(t),name:t}));
      return {n,b,total:parts.reduce((a,p)=>a+p.v,0),parts,l1:unit==="day"?dy(g.start):tm(g.start),l2:unit==="day"?"":dy(g.start),full,
        tip:(unit==="day"?dy(g.start):dy(g.start)+", "+tm(g.start)+" to "+tm(g.end))+": "+n+" press"+(n===1?"":"es")+(WHO==="Both"?" (Matt "+cnt.Matt+", E "+cnt.E+")":"")+", "+b+" in quick repeats"};
    }).filter(c=>c.total>0);
    // 1. presses per session (or per day)
    const nm=unit==="day"?"day":"session";
    if(!cols.length){msg("sess","No counted presses for this selection");setText("sess","Presses per "+nm,"","Counted presses in each active "+nm);legend("sess",[])}
    else{
      const top=cols.reduce((a,c)=>c.total>a.total?c:a,cols[0]);
      columns("sess",cols,{label:"Presses per "+nm});
      setText("sess","Presses per "+nm,cols.length===1?"1 "+nm+": "+top.full+" ("+top.total+")":cols.length+" "+nm+"s, busiest "+top.full+" ("+top.total+")",
        "Counted presses in each active "+nm+(unit==="session"?". A pause of more than 30 minutes starts a new session; empty hours are not shown.":". Empty days are not shown."));
      legend("sess",WHO==="Both"?[{name:"Matt",color:TC("Matt")},{name:"E",color:TC("E")}]:[]);
    }
    // 2. quick-repeat rate: one column per session when there are enough sessions, otherwise the single number
    const tn=sel.length,tb=sel.filter(p=>p.in_burst).length,pct=tn?Math.round(tb/tn*100):null;
    const rc=cols.filter(c=>c.n>=5).map(c=>({total:Math.round(c.b/c.n*100),parts:[{v:Math.round(c.b/c.n*100),color:WHO==="Both"?color("ink-2"):TC(WHO)}],l1:c.l1,l2:c.l2,tip:c.tip}));
    const rtip="Share of presses inside a quick repeat (2 or more presses, each within "+GAP+" s of the one before)"+(unit==="session"?". Sessions with fewer than 5 presses are left out.":".");
    if(pct==null){msg("rate","No counted presses for this selection");setText("rate","Quick repeats","",rtip)}
    else if(rc.length>=3){
      columns("rate",rc,{ticks:[0,50,100],fmt:v=>v+"%",label:"Quick-repeat rate per "+nm});
      setText("rate","Quick repeats",pct+"% overall, "+rc[rc.length-1].total+"% in the latest "+nm,rtip);
    }else{
      q('[data-g="rate"]').innerHTML=`<div class="tr-big"><b>${pct}%</b><span>${tb} of ${tn} presses</span></div>`;
      setText("rate","Quick repeats","Share of presses in a burst",rtip);
    }
    // 3. dial levels: sorted bars of totals
    const lc={};for(const p of sel){const l=p.b==="vt"?"V/T":"Level "+(p.level||"?");lc[l]=(lc[l]||0)+1}
    const li=Object.entries(lc).map(([label,value])=>({label,value}));
    const hi=color(WHO==="Both"?"ink":WHO==="Matt"?"matt":"te"),base=color("ink-3");
    const topL=li.slice().sort((a,b)=>b.value-a.value)[0];
    hbars(q('[data-g="levels"]'),li,{hi:hi,base:base,reserve:48});
    setText("levels","Dial levels",topL?topL.label+" is used most ("+topL.value+" of "+sel.length+")":"","Presses at each dial level on the remote, "+(WHO==="Both"?"Matt and E":WHO));
    // 4. button mix: sorted bars, one color per button
    const bc={};for(const p of sel)bc[p.b]=(bc[p.b]||0)+1;
    const bi=BUTTONS.filter(b=>bc[b]).map(b=>({label:BN[b],value:bc[b],color:color(b),text:bc[b]+" ("+Math.round(bc[b]/Math.max(1,sel.length)*100)+"%)"}));
    hbars(q('[data-g="buttons"]'),bi,{reserve:92});
    const tb1=bi.slice().sort((a,b)=>b.value-a.value)[0];
    setText("buttons","Button mix",tb1?tb1.label+" is the most used ("+Math.round(tb1.value/Math.max(1,sel.length)*100)+"%)":"","Share of counted presses by button, "+(WHO==="Both"?"Matt and E":WHO));
    const un=P.filter(p=>!TRAINERS.includes(p.trainer)).length;
    q('[data-g="note"]').textContent=(un?un+" press"+(un===1?"":"es")+" with no trainer picked left out.":"");
    if(anim){const c=el.querySelector(".tr-charts");if(c){c.classList.remove("tr-refresh");void c.offsetWidth;c.classList.add("tr-refresh")}}
  }
  let rT=null;window.addEventListener("resize",()=>{clearTimeout(rT);rT=setTimeout(()=>draw(true),150)});
  try{matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>draw(true))}catch(e){}
  return {
    update(presses,gap){DATA=presses||[];if(gap)GAP=gap;draw(false)},
    setIntensity(f){const ch=f!==INTEN;INTEN=f;draw(true,ch)},
    get intensity(){return INTEN},
    get trainer(){return WHO}
  };
}
window.ECLTrends={mount:mount,today:today,levelCols:levelCols,todayByTrainer:todayByTrainer,color:color,hbars:hbars,niceTicks:niceTicks};
})();
