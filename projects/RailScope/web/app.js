"use strict";
const $=id=>document.getElementById(id);
const bounds=[[18.7,68.1],[25.3,76.4]];
let hubCount=48, searchOpen=false, searchIndex=-1, matches=[], coachData=new Map(), coachLoading=new Set();
let map=null, trackLayer=null, trackErrors=0, trackDisabled=false, marks=new Map(), trains=new Map(), selected=new URLSearchParams(location.search).get("train"), scanning=false, nextScan=0, nextDiscovery=0, cycle=0, budget=null, isActive=false;
const labels={reported:"Recent report",stale:"Stale report",outside:"Outside WR reference",unavailable:"Awaiting position"};
const statusLabels={ON_ROUTE:"On route",RUNNING:"Running",AT_STATION:"At station",HALTED:"Halted",IN_TRANSIT:"In transit",DEPARTED:"Departed",SEVERELY_DELAYED:"Delayed",DIVERTED:"Diverted",NOT_STARTED:"Not started",COMPLETED:"Completed",ARRIVED:"Arrived",CATALOG:"Schedule listed",CANCELLED:"Cancelled"};
function el(tag,cls,value){const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e}
function timeLabel(s){if(!s)return "—";const d=new Date(s);return isNaN(d)?"—":d.toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Kolkata"})}
function status(t){return statusLabels[t.status]||"Status unavailable"}
function present(t){const age=(Date.now()-Date.parse(t.observed_at))/1000;return ["reported","stale"].includes(t.location)&&Number.isFinite(t.latitude)&&Number.isFinite(t.longitude)&&age>=0&&age<=600}
function updateAge(t){if(!present(t)){if(t.location==="reported"||t.location==="stale"){t.location="unavailable";delete t.latitude;delete t.longitude}return}t.age_seconds=Math.floor((Date.now()-Date.parse(t.observed_at))/1000);t.location=t.age_seconds<=300?"reported":"stale"}
function initMap(){
 if(!window.L){$("trackToggle").disabled=true;return;}
 map=L.map("map",{zoomControl:false}).fitBounds(bounds);
 L.control.zoom({position:"bottomright"}).addTo(map);
 L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).addTo(map);
 const cities=[["Mumbai",18.97,72.82],["Surat",21.20,72.84],["Vadodara",22.31,73.18],["Ahmedabad",23.03,72.60],["Ratlam",23.33,75.04],["Rajkot",22.30,70.80],["Bhavnagar",21.76,72.15]];
 cities.forEach(([name,lat,lon])=>L.circleMarker([lat,lon],{radius:4,color:"#315e50",fillColor:"#fff",fillOpacity:1,weight:2}).addTo(map).bindTooltip(name,{direction:"right"}));
 $("fallback").hidden=true;
}
function toggleTracks(){
 if(!map||trackDisabled)return;
 const btn=$("trackToggle");
 if(trackLayer&&map.hasLayer(trackLayer)){map.removeLayer(trackLayer);btn.textContent="Show rail tracks";btn.setAttribute("aria-pressed","false");return}
 if(!trackLayer){
  trackLayer=L.tileLayer("https://tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png",{maxZoom:19,opacity:0.82,attribution:'Style: <a href="https://creativecommons.org/licenses/by-sa/2.0/">CC BY-SA 2.0</a> <a href="https://www.openrailwaymap.org/">OpenRailwayMap</a>'});
  trackLayer.on("tileload",()=>{trackErrors=0});
  trackLayer.on("tileerror",()=>{if(++trackErrors>=4&&map.hasLayer(trackLayer)){map.removeLayer(trackLayer);trackDisabled=true;btn.disabled=true;btn.textContent="Track layer unavailable";btn.setAttribute("aria-pressed","false");}});
 }
 trackErrors=0;trackLayer.addTo(map);btn.textContent="Hide rail tracks";btn.setAttribute("aria-pressed","true");
}
function coachMarker(t){
 const kind=trainType(t),shape=el("span","coach-train type-"+kind+(t.location==="stale"?" coach-stale":""));
 shape.setAttribute("aria-hidden","true");
 shape.append(el("i","coach"));
 return shape;
}
function initLegend(){
 const root=$("trainLegend");
 for(const [key,type] of Object.entries(TRAIN_TYPES)){
  const item=el("span","legend-item");item.append(el("i","train-swatch type-"+key),el("span","",type.label));root.append(item);
 }
}
function renderMarkers(){
 if(!map)return;
 const showing=new Set();
 for(const t of trains.values()){
  if(!present(t))continue;showing.add(t.key);
  const icon=L.divIcon({className:"train-pin",html:coachMarker(t),iconSize:[34,22],iconAnchor:[17,11]});
  let m=marks.get(t.key);
  if(!m){m=L.marker([t.latitude,t.longitude],{icon,title:t.name,alt:t.name}).addTo(map).on("click",()=>choose(t.key,false));marks.set(t.key,m)}
  else{m.setLatLng([t.latitude,t.longitude]);m.setIcon(icon)}
  m.unbindTooltip();m.bindTooltip(el("span","",t.id+" "+t.name+" · "+TRAIN_TYPES[trainType(t)].label),{direction:"top"});
 }
 for(const [key,m] of marks)if(!showing.has(key)){map.removeLayer(m);marks.delete(key)}
}
function eligible(t){return !!t&&t.location!=="outside"&&!["COMPLETED","ARRIVED","CANCELLED"].includes(t.status)}
function matchTrains(values,query){
 const q=query.trim().toLowerCase();if(!q)return [];
 return [...values].filter(t=>eligible(t)&&(String(t.id).includes(q)||String(t.name).toLowerCase().includes(q))).sort((a,b)=>Number(String(b.id).startsWith(q))-Number(String(a.id).startsWith(q))||Number(present(b))-Number(present(a))||a.id.localeCompare(b.id));
}
function choose(key,pan=true){
 selected=key;const u=new URL(location.href);if(key)u.searchParams.set("train",key);else u.searchParams.delete("train");history.replaceState(null,"",u);
 searchOpen=false;searchIndex=-1;$("search").value="";$("search").blur();render();
 const t=trains.get(key);if(pan&&map&&eligible(t)&&present(t))map.setView([t.latitude,t.longitude],Math.max(map.getZoom(),10));
 if(eligible(t))loadCoaches(t);
}
function renderList(){
 const root=$("trainResults"),q=$("search").value,visible=searchOpen&&!!q.trim();root.hidden=!visible;$("search").setAttribute("aria-expanded",String(visible));$("searchClear").hidden=!q;
 if(!visible){matches=[];$("search").removeAttribute("aria-activedescendant");return}
 matches=matchTrains(trains.values(),q);if(searchIndex>=matches.length)searchIndex=-1;
 root.replaceChildren();
 for(let i=0;i<matches.length;i++){
  const t=matches[i],b=el("button","search-result"+(i===searchIndex?" focused":""));b.type="button";b.id="train-option-"+i;b.setAttribute("role","option");b.setAttribute("aria-selected",String(i===searchIndex));b.tabIndex=-1;
  const top=el("div","result-top");top.append(el("i","train-swatch type-"+trainType(t)),el("strong","",t.id),el("span","",t.name));
  b.append(top,el("small","",(present(t)?"Position available":"Awaiting position")+" · "+t.origin+" to "+t.destination));
  b.onmousedown=e=>e.preventDefault();b.onclick=()=>choose(t.key);root.append(b);
 }
 if(!matches.length)root.append(el("div","search-empty",trains.size?"No matching discovered WR trains.":"Waiting for train discovery…"));
 if(searchIndex>=0){$("search").setAttribute("aria-activedescendant","train-option-"+searchIndex);$("train-option-"+searchIndex)?.scrollIntoView({block:"nearest"})}else $("search").removeAttribute("aria-activedescendant");
}
async function loadCoaches(t){
 if(!t.token||coachLoading.has(t.id)||coachData.has(t.id))return;
 coachLoading.add(t.id);renderDetail();
 try{const data=await call("/api/radar/coaches",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:t.token})});coachData.set(t.id,data)}
 catch(e){coachData.set(t.id,{status:"error"})}
 finally{coachLoading.delete(t.id);if(trains.get(selected)?.id===t.id)renderDetail()}
}
function coachSection(t){
 const section=el("section","coach-section");section.append(el("h3","","Coach position"));
 const info=coachData.get(t.id);
 if(!info){section.append(el("p","coach-note","Loading coach formation…"));return section}
 if(info.status!=="ok"||!info.formation){const messages={auth:"Coach formation needs the schedule:read permission on the RailCore key.",not_found:"No published coach formation for this train.",limited:"Coach lookup is temporarily limited by the request budget.",outside:"No longer within the WR tracking area.",error:"Coach formation unavailable right now."};section.append(el("p","coach-note",messages[info.status]||"Coach formation unavailable."));return section}
 const f=info.formation;section.append(el("p","coach-note",[f.total_coaches===null?null:f.total_coaches+" coaches",f.rake_type||null,f.composition_basis==="secondary"?"Secondary source":null].filter(Boolean).join(" · ")));
 const strip=el("div","formation");strip.setAttribute("aria-label","Published coach order, front to rear");
 for(const c of f.coaches){const row=el("div","formation-row");row.append(el("span","coach-index",String(c.position)));const v=el("span","formation-coach "+(c.is_locomotive?"engine":c.coach_type==="POWER_CAR"?"power":c.class_code==="SL"?"sleeper":c.class_code==="GS"?"general":"reserved"),c.name);v.title=c.class_name;row.append(v,el("span","formation-class",c.class_name||c.class_code));strip.append(row)}
 section.append(el("small","formation-front","Published front"),strip,el("small","formation-front","Published rear"));
 if(f.reversal_stations.length)section.append(el("p","coach-note","Order may reverse at "+f.reversal_stations.join(", ")+"."));
 section.append(el("p","coach-note","Reference formation, not live platform placement. Actual rake may differ. Fetched "+timeLabel(info.fetched_at)+" IST."));return section
}
function freshJourney(t){const age=Date.now()-Date.parse(t.observed_at);return Number.isFinite(age)&&age>=0&&age<=600000}
function delayLabel(t){if(!freshJourney(t)||!Number.isFinite(t.delay_minutes))return "Not reported";return t.delay_minutes===0?"On time":Math.abs(t.delay_minutes)+" min "+(t.delay_minutes>0?"late":"early")}
function renderDetail(){
 const d=$("detail"),t=trains.get(selected),scroll=d.scrollTop;d.replaceChildren();d.hidden=!eligible(t);$("mainRadar").classList.toggle("panel-open",eligible(t));if(!eligible(t))return;
 const close=el("button","close","×");close.setAttribute("aria-label","Close train details");close.onclick=()=>choose(null);d.append(close);
 const type=el("div","detail-type");type.append(el("i","train-swatch type-"+trainType(t)),el("span","",TRAIN_TYPES[trainType(t)].label));d.append(el("span","pill "+t.location,labels[t.location]||"Awaiting position"),el("h2","",t.name),type,el("div","route",t.id+" · "+t.origin+" → "+t.destination));
 const g=el("div","metricgrid");
 function metric(label,value){const b=el("div");b.append(el("small","",label),el("strong","",value));g.append(b)}
 const recent=freshJourney(t);
 metric("Status",status(t));metric("Delay",delayLabel(t));
 metric(t.speed_basis==="estimated"?"Estimated speed":t.speed_basis==="stationary"?"Stationary speed":"Provider speed",recent&&Number.isFinite(t.speed_kmph)?t.speed_kmph+" km/h":"—");
 metric("Next ETA (IST)",recent?timeLabel(t.eta_next):"—");d.append(g);
 const journey=el("div","journey");
 const routeHead=el("div","journey-heading","Journey overview");journey.append(routeHead);
 for(const [label,name,cls] of [["Origin",t.origin,""],["Last station anchor",t.current_station_name||t.current_station||"Not reported","current"],["Next station",recent&&t.next_station&&t.next_station!=="—"?t.next_station:"Not reported","next"],["Destination",t.destination,""]]){
  const step=el("div","journey-step "+cls);step.append(el("i","journey-dot"),el("div","",undefined));step.lastChild.append(el("small","",label),el("strong","",name||"Unknown"));journey.append(step);
 }
 journey.append(el("p","journey-note","Station anchors from the feed; not a complete stop list."));d.append(journey,coachSection(t));
 const share=el("button","share","Copy tracking link");share.onclick=async()=>{try{await navigator.clipboard.writeText(location.href);share.textContent="Link copied"}catch{share.textContent="Copy the browser address"}};d.append(share);
 d.append(el("p","details-note",present(t)?"Source report "+timeLabel(t.observed_at)+" IST · "+t.age_seconds+" sec old. GPS and exact track not independently verified.":recent?"Recent provider status, but no confirmed mappable position within the WR reference.":"No recent position confirmed; last available station information may be outdated."));d.scrollTop=scroll;
}
function render(){
 for(const [key,t] of trains){if(!eligible(t)){trains.delete(key);if(selected===key){selected=null;const u=new URL(location.href);u.searchParams.delete("train");history.replaceState(null,"",u)}}else updateAge(t);}
 $("count").textContent=[...trains.values()].filter(present).length;
 $("catalogCount").textContent=trains.size;
 renderList();renderMarkers();renderDetail();const picked=trains.get(selected);if(picked&&!coachData.has(picked.id)&&!coachLoading.has(picked.id))loadCoaches(picked);
}
async function call(path,options){
 const r=await fetch(path,{cache:"no-store",...options});
 const data=await r.json();if(r.status===423){isActive=false;throw Error("Radar temporarily paused.")}
 if(!r.ok)throw Error(data.error||data.issue||"Radar request failed");return data
}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function report(message){$("radarStatus").textContent=message+(budget?" · "+budget.day+" local requests left (24h)":"")}
async function discover(){
 let hubs=0,limited=0,failed=0;
 const found=new Map();
 for(let i=0;i<Math.ceil(hubCount/4);i++){
  if(document.hidden||!isActive)break;
  const result=await call("/api/radar/discover?batch="+i);budget=result.budget;
  for(const b of result.results){
   if(b.status==="ok"||b.status==="cached"){hubs++;for(const t of b.trains){
    const old=found.get(t.key);
    if(!old||Date.parse(t.observed_at)>Date.parse(old.observed_at))found.set(t.key,t);
   }}else if(b.status==="limited")limited++;else failed++;
  }
  for(const t of found.values()){const old=trains.get(t.key);if(old&&present(old))trains.set(t.key,{...t,...old,token:t.token,discovered_at:t.discovered_at});else trains.set(t.key,t)}
  report("Discovering: "+Math.min(hubCount,(i+1)*4)+"/"+hubCount+" hubs checked");render();await pause(250);
 }
 // Drop entries only after their discovery proof expires, or a full successful discovery no longer sees them.
 const now=Date.now();
 for(const [key,t] of trains)if(now-t.discovered_at>=7200000||hubs===hubCount&&!found.has(key))trains.delete(key);
 nextDiscovery=now+(hubs===hubCount?120:5)*60000;
 report(hubs+"/"+hubCount+" hubs returned data · "+limited+" budget/cooldown limited · "+failed+" failed");render();
}
async function positions(){
 const candidates=[...trains.values()].filter(t=>t.token&&Date.now()-t.discovered_at<7200000&&eligible(t));
 if(!candidates.length){report(budget&&(!budget.day||!budget.month)?"Request budget exhausted; waiting for reset.":"No active journeys confirmed yet. Discovery will retry automatically.");return}
 const shift=(cycle*16)%candidates.length;
 const order=[...candidates.slice(shift),...candidates.slice(0,shift)];cycle++;
 let checks=0,limited=0,failed=0;
 // Complete as much of each five-minute sweep as budget/time allow. Rotate the next sweep rather than silently favoring the first trains.
 const deadline=Date.now()+270000;
 for(let i=0;i<order.length;i+=4){
  if(document.hidden||!isActive||Date.now()>deadline||budget&&(!budget.day||!budget.month))break;
  const batch=order.slice(i,i+4);
  const data=await call("/api/radar/positions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({tokens:batch.map(t=>t.token)})});budget=data.budget;
  for(const item of data.results){
   const t=trains.get(item.key);if(!t)continue;
   if(item.position){trains.set(item.key,{...t,...item.position,latitude:item.position.latitude,longitude:item.position.longitude,observed_at:item.position.observed_at||null});checks++}
   else if(item.status==="limited")limited++;else failed++;
  }
  report("Position sweep: "+Math.min(i+4,order.length)+"/"+order.length+" candidates");render();
  // Stay below the provider's 120/min plan limit even if the upstream responses are very fast.
  await pause(2800);
 }
 report("Sweep: "+checks+" returned · "+limited+" limited · "+failed+" failed · "+Math.max(0,order.length-checks-limited-failed)+" not reached");render();
}
function healthMetric(label,value,note){
 const node=el("div","health-metric");node.append(el("small","",label),el("strong","",value),el("span","",note));return node
}
function percent(n,d){return d?Math.round(n/d*100)+"%":"—"}
function drawHealth(h){
 const root=$("healthContent");root.replaceChildren();
 const g=el("div","health-grid");
 g.append(healthMetric("Provider response success",h.attempts.success_pct===null?"—":h.attempts.success_pct+"%",h.attempts.successes+" / "+h.attempts.completed+" completed requests · 24h"),
 healthMetric("Fresh candidate coverage",percent(h.fresh,h.candidates),h.fresh+" fresh of "+h.candidates+" discovered runs"),
 healthMetric("Median position age",h.median_age_seconds===null?"—":Math.round(h.median_age_seconds)+"s","Mapped reports only · 10-minute cutoff"),
 healthMetric("Discovery hubs",h.hubs_cached+" / "+h.hubs_total,"Station boards cached in last 2h"));
 root.append(g);
 const quota=el("section","health-section");quota.append(el("h3","","Local request budget"));
 for(const [key,label] of [["day","Rolling 24 hours"],["month","Rolling 30 days"]]){
  const used=h.limits[key]-h.budget[key],line=el("div","quota-line");line.append(el("span","",label),el("strong","",used.toLocaleString("en-IN")+" / "+h.limits[key].toLocaleString("en-IN")));
  const bar=el("progress","");bar.max=h.limits[key];bar.value=used;bar.setAttribute("aria-label",label+" requests used");quota.append(line,bar);
 }
 quota.append(el("p","health-note","Local protective limits, not the provider’s billing balance. Opening this dashboard uses no RailCore credits."));root.append(quota);
 const sections=el("section","health-section");sections.append(el("h3","","Candidate positions"),el("p","health-note",h.fresh+" fresh · "+h.stale+" stale · "+h.unavailable+" unavailable · "+h.outside+" outside reference · "+h.ended+" ended"));
 const table=el("table","health-table");const head=el("thead"),tr=el("tr");for(const v of ["Division","Candidates","Fresh","Stale"])tr.append(el("th","",v));head.append(tr);table.append(head);
 const body=el("tbody");for(const division of ["MUMBAI CENTRAL","VADODARA","AHMEDABAD","RATLAM","RAJKOT","BHAVNAGAR",...Object.keys(h.divisions).filter(v=>!["MUMBAI CENTRAL","VADODARA","AHMEDABAD","RATLAM","RAJKOT","BHAVNAGAR"].includes(v))]){
  const row=h.divisions[division]||{candidates:0,fresh:0,stale:0},r=el("tr");for(const v of [division,row.candidates,row.fresh,row.stale])r.append(el("td","",v));body.append(r)
 }
 table.append(body);sections.append(table);root.append(sections);
 const latest=el("section","health-section");latest.append(el("h3","","Request diagnostics"),el("p","health-note",h.attempts.total+" attempts · "+h.attempts.errors+" failed responses · "+h.attempts.pending+" pending"),el("p","health-note","Latest mapped report: "+(h.last_observed_at?timeLabel(h.last_observed_at)+" IST":"None in the last ten minutes")+". Uptime and true GPS accuracy are not measured yet."));root.append(latest);
 root.append(el("p","health-note disclosure","Coverage is relative to sampled board candidates, not every train on Western Railway. Provider response success does not guarantee coordinate availability or accuracy."));
}
let healthBusy=false;
async function refreshHealth(){
 if(healthBusy)return;healthBusy=true;$("healthRefresh").disabled=true;$("healthStatus").textContent="Reading database diagnostics…";
 try{const h=await call("/api/radar/health");drawHealth(h);$("healthStatus").textContent="Snapshot "+timeLabel(h.as_of)+" IST · viewer-triggered radar"}
 catch(e){$("healthStatus").textContent="Could not refresh diagnostics: "+e.message}
 finally{healthBusy=false;$("healthRefresh").disabled=false}
}
async function tick(){
 if(scanning||document.hidden)return;scanning=true;
 try{
  const s=await call("/api/radar/status");budget=s.budget;isActive=s.open;hubCount=s.hubs||hubCount;
  $("mode").textContent=s.open?(s.configured?"● Radar connected":"Setup incomplete"):"● Radar paused";
  if(!s.open){trains.clear();render();report("The live radar is temporarily paused");nextDiscovery=0;nextScan=0;return}
  if(!s.configured){report("Live backend unavailable.");return}
  const start=Date.now();
  if(start>=nextDiscovery)await discover();
  if(start>=nextScan){nextScan=start+300000;await positions()}
 }catch(e){report(e.message||"Radar temporarily unavailable")}
 finally{scanning=false;render()}
}
$("search").addEventListener("input",()=>{searchOpen=true;searchIndex=-1;renderList()});
$("search").addEventListener("focus",()=>{searchOpen=true;renderList()});
$("search").addEventListener("keydown",e=>{
 if(e.key==="Escape"){searchOpen=false;renderList();return}
 if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();searchOpen=true;renderList();if(!matches.length)return;searchIndex=e.key==="ArrowDown"?(searchIndex+1)%matches.length:(searchIndex<=0?matches.length-1:searchIndex-1);renderList()}
 if(e.key==="Enter"&&searchOpen&&matches.length){e.preventDefault();choose(matches[Math.max(0,searchIndex)].key)}
});
$("searchClear").onclick=()=>{$("search").value="";searchIndex=-1;$("search").focus();renderList()};
document.addEventListener("pointerdown",e=>{if(!$("searchWrap").contains(e.target)){searchOpen=false;renderList()}});
document.addEventListener("focusin",e=>{if(!$("searchWrap").contains(e.target)){searchOpen=false;renderList()}});

$("reset").onclick=()=>map?.fitBounds(bounds);
$("trackToggle").onclick=toggleTracks;
$("healthOpen").onclick=()=>{$("healthDialog").showModal();refreshHealth()};
$("healthRefresh").onclick=refreshHealth;
$("feedbackOpen").onclick=()=>$("feedback").showModal();
document.querySelectorAll("[data-kind]").forEach(btn=>btn.onclick=()=>{try{localStorage.setItem("railscope-preview-feedback",btn.dataset.kind);$("feedbackResult").textContent="Feedback stored on this device."}catch{$("feedbackResult").textContent="Could not save feedback."}});
initLegend();initMap();render();tick();setInterval(tick,30000);setInterval(render,30000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick()});
