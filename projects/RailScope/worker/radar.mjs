// All calls use the existing server-only RailCore credential and global budget.
const HUBS=["MMCT","BDTS","ST","NDB","BRC","ANND","GDA","BH","ADI","MSH","PNU","GIMB","RTM","INDB","UJN","NAD","RJT","SUNR","WKR","OKHA","BVC","VRL","JND","PBR","BSR","BVI","VAPI","BL","UDN","VYA","DDE","ASV","SBT","VTA","VG","DHG","BLDI","RDHP","BHUJ","DHD","COR","NMH","MDS","DADN","DWX","FTD","JAM","BTD"];
const BOARD_ACTIVE=new Set(["ON_ROUTE","AT_STATION","DEPARTED","SEVERELY_DELAYED","DIVERTED","RUNNING","HALTED","IN_TRANSIT"]);
const MUMBAI_LOCAL=new Set("CCG MEL CYR GTR MMCT BCT MX PL PBHD DDR MRU MM BA BDTS KHAR STC VLP ADH JOS RMAR GMN MDD KILE BVI DIC MIRA BYR NIG BSR NSP VR VTN SAH KLV PLG UOI BOR VGN DRD".split(" "));
// D1 cache survives Worker isolate recycling and deployments, unlike in-memory maps.
async function readRadarCache(db,key,now,ttl){
 const row=await db.prepare("SELECT at,payload FROM radar_cache WHERE cache_key=?").bind(key).first();
 if(!row||!Number.isFinite(row.at)||now-row.at>=ttl||row.at>now)return null;
 try{return JSON.parse(row.payload)}catch{return null}
}
async function writeRadarCache(db,key,now,payload){
 await db.prepare("INSERT INTO radar_cache(cache_key,at,payload) VALUES(?,?,?) ON CONFLICT(cache_key) DO UPDATE SET at=excluded.at,payload=excluded.payload WHERE excluded.at>=radar_cache.at").bind(key,now,JSON.stringify(payload)).run();
}
export function isOpen(now){return Number.isFinite(now)}
const validId=x=>typeof x==="string"&&/^[A-Z0-9]{4,6}$/.test(x);
const validDate=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x+"T00:00:00+05:30"));
const localTrain=x=>x.train_type==="SUBURBAN"&&[x.source_station_code,x.destination_station_code,x.current_station_code].some(s=>MUMBAI_LOCAL.has(s));
const safeCode=x=>typeof x==="string"&&/^[A-Z0-9]{1,6}$/.test(x)?x:null;
function textValue(x,fallback="Unknown"){return typeof x==="string"&&x.trim()?x.slice(0,100):fallback}
export function discoverBoard(payload,station,wr,now){
 if(payload?.success!==true||payload.data?.station_code!==station||!Array.isArray(payload.data.trains))throw Error("Invalid station board");
 const out=new Map();
 for(const t of payload.data.trains){
  if(!validId(t.train_number)||!validDate(t.start_date)||!BOARD_ACTIVE.has(t.status)||t.cancellation?.fully_cancelled||localTrain(t))continue;
  const current=safeCode(t.current_station_code);
  // Board may include trains that have not entered WR or have already left it.
  // Require a known WR passenger-station anchor before listing as an active regional candidate.
  if(!current||!wr[current])continue;
  const key=t.train_number+"@"+t.start_date;
  const observed=dateMs(t.last_reported_at);
  const item={key,id:t.train_number,journey_date:t.start_date,name:textValue(t.extended_train_name||t.train_name,t.train_number),origin:textValue(t.source_station_name,t.source_station_code||"Unknown"),destination:textValue(t.destination_station_name,t.destination_station_code||"Unknown"),category:textValue(t.train_type,"Unknown"),division:wr[current],status:t.status,location:"unavailable",board_station:station,current_station:current,current_station_name:textValue(t.current_station_name,current),observed_at:observed?new Date(observed).toISOString():null,discovered_at:now};
  if(!out.has(key)||Date.parse(item.observed_at)>Date.parse(out.get(key).observed_at))out.set(key,item);
 }
 return [...out.values()];
}
async function hmacKey(secret){return crypto.subtle.importKey("raw",new TextEncoder().encode(secret+":railscope-radar-v1"),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"])}
async function signRun(t,secret,now){
 const payload=[t.id,t.journey_date,now+7200000].join("|");
 const sig=new Uint8Array(await crypto.subtle.sign("HMAC",await hmacKey(secret),new TextEncoder().encode(payload)));
 return payload+"|"+Array.from(sig,b=>b.toString(16).padStart(2,"0")).join("");
}
async function verifyRun(token,secret,now){
 if(typeof token!=="string"||token.length>140)return null;
 const [id,date,expiry,signature,...rest]=token.split("|");
 if(rest.length||!validId(id)||!validDate(date)||!/^\d{13}$/.test(expiry)||Number(expiry)<now||Number(expiry)>now+7200000||!/^[0-9a-f]{64}$/.test(signature))return null;
 const bytes=Uint8Array.from(signature.match(/../g),x=>parseInt(x,16));
 const ok=await crypto.subtle.verify("HMAC",await hmacKey(secret),bytes,new TextEncoder().encode([id,date,expiry].join("|")));
 return ok?{id,date,key:id+"@"+date}:null;
}
const radarReserveSql=`INSERT INTO attempts(id,train,at,outcome)
SELECT ?,?,?,'pending'
WHERE (SELECT COUNT(*) FROM attempts WHERE at>=?)<1000
AND (SELECT COUNT(*) FROM attempts WHERE at>=?)<30000
AND (SELECT COUNT(*) FROM attempts WHERE at>=?)<90
AND NOT EXISTS(SELECT 1 FROM attempts WHERE train=? AND at>=?)
AND NOT EXISTS(SELECT 1 FROM attempts WHERE (outcome='auth' AND at>=?) OR (outcome='rate' AND at>=?) OR (outcome IN ('quota','quota_exhausted') AND at>=?))`;
async function radarReserve(db,identity,now,interval,uuid){
 const t=Math.floor(now/1000);
 const r=await db.prepare(radarReserveSql).bind(uuid,identity,t,t-86400,t-30*86400,t-60,identity,t-interval,t-3600,t-900,t-86400).run();
 return r.meta.changes===1;
}
async function remainingBudget(db,now){
 const t=Math.floor(now/1000);
 const row=await db.prepare("SELECT SUM(CASE WHEN at>=? THEN 1 ELSE 0 END) AS day,COUNT(*) AS month FROM attempts WHERE at>=?").bind(t-86400,t-30*86400).first();
 return {day:Math.max(0,1000-Number(row?.day||0)),month:Math.max(0,30000-Number(row?.month||0))};
}
async function providerCall(env,id,path,interval,now,transport){
 const uuid=crypto.randomUUID();let outcome="error";
 if(!await radarReserve(env.DB,id,now,interval,uuid))return {status:"limited"};
 try{
  const response=await transport("https://ir.railcore.tech/v1/"+path,{headers:{"X-RailCore-Key":env.RAILCORE_KEY,"Accept":"application/json"},signal:AbortSignal.timeout(12000),cache:"no-store",redirect:"error"});
  if(response.status===403&&id.startsWith("coach:")){outcome="coach_auth";return {status:"auth"}}
  if(response.status===401||response.status===403){outcome="auth";return {status:"auth"}}
  if(response.status===404&&id.startsWith("coach:")){outcome="not_found";return {status:"not_found"}}
  if(response.status===402){outcome="quota_exhausted";return {status:"limited"}}
  if(response.status===429){outcome="rate";return {status:"rate"}}
  if(!response.ok)return {status:"error"};
  const body=await response.json();
  if(body?.success!==true)return {status:"error"};
  const remaining=response.headers.get("X-RailCore-Credits-Remaining");
  outcome=remaining!==null&&Number.isFinite(Number(remaining))&&Number(remaining)<500?"quota":"ok";
  return {status:"ok",body};
 }catch{return {status:"error"}}
 finally{try{await env.DB.prepare("UPDATE attempts SET outcome=? WHERE id=?").bind(outcome,uuid).run()}catch{}}
}
export function radarPosition(payload,run,wr,now){
 const d=payload?.data;
 if(payload?.success!==true||String(d?.train_number)!==run.id||d?.journey_date!==run.date)throw Error("Run mismatch");
 const status=d.cancellation?.status==="CANCELLED"||d.cancellation?.fully_cancelled===true?"CANCELLED":textValue(d.status,"UNKNOWN");
 const current=safeCode(d.current_station_code);
 const row={key:run.key,id:run.id,journey_date:run.date,status,division:wr[current]||null,current_station:current,current_station_name:textValue(d.current_station_name,current||"—"),location:"unavailable",received_at:now};
 const observed=dateMs(d.freshness?.last_reported_at||d.last_reported_at);
 if(observed!==null&&observed<=now&&now-observed<=600000){
  row.observed_at=new Date(observed).toISOString();
  row.delay_minutes=validNum(d.delay_minutes)?d.delay_minutes:null;
  row.next_station=textValue(d.next_station_name||d.next_station_code,"—");
  row.eta_next=dateMs(d.next_stop?.eta)!==null?d.next_stop.eta:null;
  row.speed_kmph=validNum(d.speed_kmph)&&d.speed_kmph>=0?d.speed_kmph:null;
  row.speed_basis=d.speed_basis==="estimated"?"estimated":d.speed_basis==="stationary"?"stationary":"unknown";
 }
 if(current&&!wr[current]){row.location="outside";return row}
 if(!BOARD_ACTIVE.has(status))return row;
 if(!current)return row;
 if(observed===null||observed>now||now-observed>600000)return row;
 const a=d.latitude,b=d.longitude;
 if(!validNum(a)||!validNum(b)||a<18.3||a>26||b<68||b>77)return row;
 return {...row,latitude:a,longitude:b,age_seconds:Math.floor((now-observed)/1000),location:now-observed<=300000?"reported":"stale"};
}
const terminalStatus=t=>["COMPLETED","ARRIVED","CANCELLED"].includes(t?.status);
export function isExcluded(t,position){
 if(!position||!(position.location==="outside"||terminalStatus(position)))return false;
 // Re-entry is possible: require later station-board evidence before polling again.
 const boardObserved=dateMs(t?.observed_at),positionObserved=dateMs(position.observed_at);
 return boardObserved===null||boardObserved<=(positionObserved??position.received_at??0);
}
export function normalizeCoaches(payload,id){
 const d=payload?.data;
 if(payload?.success!==true||String(d?.train_number)!==id||!Array.isArray(d.coach_position)||!d.coach_position.length||d.coach_position.length>100)throw Error("Invalid coach formation");
 const coaches=d.coach_position.map(c=>({position:Number(c.position_from_engine??c.sequence),name:textValue(c.coach_name,""),class_code:textValue(c.class_code,""),class_name:textValue(c.class_name,""),coach_type:textValue(c.coach_type,""),is_locomotive:c.is_locomotive===true}));
 if(coaches.some(c=>!Number.isInteger(c.position)||c.position<1||!c.name)||new Set(coaches.map(c=>c.position)).size!==coaches.length)throw Error("Invalid coach order");
 coaches.sort((a,b)=>a.position-b.position);
 return {train_number:id,coaches,total_coaches:Number.isInteger(d.total_coaches)?d.total_coaches:null,rake_type:textValue(d.rake_type,""),composition_basis:textValue(d.composition_basis,""),reversal_stations:Array.isArray(d.reversal_stations)?d.reversal_stations.slice(0,50).map(x=>textValue(x.station_name,x.station_code||"")).filter(Boolean):[]};
}
export function summarizeRadarCache(rows,now){
 const boards=new Set(),candidates=new Map(),positions=new Map();
 for(const entry of rows){
  if(!Number.isFinite(entry.at)||entry.at>now)continue;
  let value;try{value=JSON.parse(entry.payload)}catch{continue}
  if(entry.cache_key.startsWith("board:")&&now-entry.at<7200000&&Array.isArray(value)){
   boards.add(entry.cache_key.slice(6));
   for(const t of value)if(t?.key&&(!candidates.has(t.key)||t.discovered_at>candidates.get(t.key).discovered_at))candidates.set(t.key,t);
  }else if(entry.cache_key.startsWith("run:")&&value?.key)positions.set(value.key,value);
 }
 const divisionStats={},ages=[];let fresh=0,stale=0,outside=0,ended=0,lastObserved=null;
 for(const [key,t] of candidates){
  const p=positions.get(key),division=p?.division||t.division||"Unknown";
  const d=divisionStats[division]??={candidates:0,fresh:0,stale:0};
  d.candidates++;
  const when=dateMs(p?.observed_at),age=when===null?null:Math.floor((now-when)/1000);
  if(p&&["COMPLETED","ARRIVED","CANCELLED"].includes(p.status)){ended++;continue}
  if(p?.location==="outside"){outside++;continue}
  if(p&&["reported","stale"].includes(p.location)&&validNum(p.latitude)&&validNum(p.longitude)&&age!==null&&age>=0&&age<=600){
   if(age<=300){fresh++;d.fresh++}else{stale++;d.stale++}
   ages.push(age);lastObserved=lastObserved===null?when:Math.max(lastObserved,when);
  }
 }
 ages.sort((a,b)=>a-b);const n=ages.length,mid=Math.floor(n/2);
 return {hubs_cached:boards.size,hubs_total:HUBS.length,candidates:candidates.size,fresh,stale,outside,ended,unavailable:candidates.size-fresh-stale-outside-ended,median_age_seconds:n?(n%2?ages[mid]:(ages[mid-1]+ages[mid])/2):null,last_observed_at:lastObserved===null?null:new Date(lastObserved).toISOString(),divisions:divisionStats};
}
async function radarHealth(db,now){
 const t=Math.floor(now/1000);
 const [{results:attempts},{results:cache},budget]=await Promise.all([
  db.prepare("SELECT outcome,COUNT(*) AS count FROM attempts WHERE at>=? GROUP BY outcome").bind(t-86400).all(),
  db.prepare("SELECT cache_key,at,payload FROM radar_cache WHERE at>=?").bind(now-7200000).all(),
  remainingBudget(db,now)
 ]);
 const outcomes=Object.fromEntries(attempts.map(r=>[r.outcome,Number(r.count)]));
 const completed=Object.entries(outcomes).filter(([k])=>k!=="pending").reduce((a,[,v])=>a+v,0);
 const successes=(outcomes.ok||0)+(outcomes.quota||0);
 return {as_of:new Date(now).toISOString(),...summarizeRadarCache(cache,now),attempts:{total:completed+(outcomes.pending||0),completed,successes,pending:outcomes.pending||0,errors:completed-successes,success_pct:completed?Math.round(successes/completed*1000)/10:null,outcomes},budget,limits:{day:1000,month:30000},mode:"viewer-triggered"};
}
export async function radarApi(request,env,wr,dependencies={}){
 const u=new URL(request.url),now=dependencies.now??Date.now(),open=isOpen(now);
 if(u.pathname==="/api/radar/status"&&request.method==="GET"){
  let budget=null;try{if(env.DB)budget=await remainingBudget(env.DB,now)}catch{}
  return json({open,configured:Boolean(env.DB&&env.RAILCORE_KEY),hubs:HUBS.length,station_reference:Object.keys(wr).length,budget,window:"24 hours · IST",mode:"viewer-triggered"});
 }
 if(!open)return json({open:false,issue:"Radar temporarily paused."},423);
 if(!env.DB||!env.RAILCORE_KEY)return json({issue:"Live integration unavailable."},503);
 if(u.pathname==="/api/radar/health"&&request.method==="GET")return json(await radarHealth(env.DB,now));
 const transport=dependencies.fetch??fetch;
 if(u.pathname==="/api/radar/discover"&&request.method==="GET"){
  const batch=Number(u.searchParams.get("batch"));
  if(!Number.isInteger(batch)||batch<0||batch>=Math.ceil(HUBS.length/4))return json({error:"Unknown discovery batch"},400);
  const codes=HUBS.slice(batch*4,batch*4+4);
  if(batch===0)await env.DB.prepare("DELETE FROM radar_cache WHERE at<?").bind(now-86400000).run();
  const results=await Promise.all(codes.map(async station=>{
   const cacheKey="board:"+station;
   const entry=await readRadarCache(env.DB,cacheKey,now,7200000);
   if(entry)return {station,status:"cached",trains:entry};
   // Recover a missing/expired cache after five minutes; the durable cache normally
   // serves boards for two hours. Global daily/monthly/rate caps still apply.
   const response=await providerCall(env,cacheKey,"stations/"+station+"/live?window_hours=8",300,now,transport);
   if(response.status!=="ok")return {station,status:response.status,trains:[]};
   try{const rows=discoverBoard(response.body,station,wr,now);const trains=await Promise.all(rows.map(async t=>({...t,token:await signRun(t,env.RAILCORE_KEY,now)})));await writeRadarCache(env.DB,cacheKey,now,trains);return {station,status:"ok",trains}}
   catch{return {station,status:"error",trains:[]}}
  }));
  // A stale board must not resurrect a run already confirmed outside the zone.
  const {results:known}=await env.DB.prepare("SELECT cache_key,payload FROM radar_cache WHERE at>=? AND cache_key LIKE 'run:%'").bind(now-86400000).all();
  const previous=new Map();for(const row of known){try{previous.set(row.cache_key.slice(4),JSON.parse(row.payload))}catch{}}
  for(const board of results){board.trains=board.trains.filter(t=>!isExcluded(t,previous.get(t.key)));}
  return json({open:true,results,budget:await remainingBudget(env.DB,now)});
 }
 if(u.pathname==="/api/radar/coaches"&&request.method==="POST"){
  let token;try{token=(await request.json()).token}catch{return json({error:"Invalid request"},400)}
  const run=await verifyRun(token,env.RAILCORE_KEY,now);
  if(!run)return json({error:"Select a currently discovered train first."},400);
  const position=await readRadarCache(env.DB,"run:"+run.key,now,86400000);
  if(position&&(position.location==="outside"||terminalStatus(position)))return json({status:"outside"});
  const key="coach:"+run.id,old=await readRadarCache(env.DB,key,now,86400000);
  if(old)return json(old);
  const response=await providerCall(env,key,"trains/"+run.id+"/coach-position",86400,now,transport);
  if(response.status==="not_found"||response.status==="auth"){const result={status:response.status};await writeRadarCache(env.DB,key,now,result);return json(result)}
  if(response.status!=="ok")return json({status:response.status});
  try{const result={status:"ok",formation:normalizeCoaches(response.body,run.id),fetched_at:new Date(now).toISOString()};await writeRadarCache(env.DB,key,now,result);return json(result)}catch{return json({status:"error"})}
 }
 if(u.pathname==="/api/radar/positions"&&request.method==="POST"){
  const raw=await request.text();if(raw.length>1500)return json({error:"Batch too large"},413);
  let tokens;try{tokens=JSON.parse(raw).tokens}catch{return json({error:"Invalid request"},400)}
  if(!Array.isArray(tokens)||tokens.length<1||tokens.length>4)return json({error:"1–4 signed run tokens required"},400);
  const runs=await Promise.all(tokens.map(t=>verifyRun(t,env.RAILCORE_KEY,now)));
  if(runs.some(r=>!r))return json({error:"Expired or invalid run token"},400);
  const unique=[...new Map(runs.map(r=>[r.key,r])).values()];
  const {results:boards}=await env.DB.prepare("SELECT payload FROM radar_cache WHERE at>=? AND cache_key LIKE 'board:%'").bind(now-7200000).all();
  const recentBoards=new Map();for(const board of boards){try{for(const t of JSON.parse(board.payload)){const old=recentBoards.get(t.key);if(!old||(dateMs(t.observed_at)??0)>(dateMs(old.observed_at)??0))recentBoards.set(t.key,t)}}catch{}}

  const results=await Promise.all(unique.map(async run=>{
   const cacheKey="run:"+run.key;
   const held=await readRadarCache(env.DB,cacheKey,now,86400000);
   if(held&&(isExcluded(recentBoards.get(run.key),held)||now-held.received_at<300000))return {key:run.key,status:"cached",position:held};
   const r=await providerCall(env,"run:"+run.key,"trains/"+run.id+"/live?date="+run.date,300,now,transport);
   if(r.status!=="ok")return {key:run.key,status:r.status};
   try{const position=radarPosition(r.body,run,wr,dependencies.now??Date.now());await writeRadarCache(env.DB,cacheKey,position.received_at,position);return {key:run.key,status:"ok",position}}
   catch{return {key:run.key,status:"error"}}
  }));
  return json({open:true,results,budget:await remainingBudget(env.DB,now)});
 }
 return json({error:"Not found"},404);
}
