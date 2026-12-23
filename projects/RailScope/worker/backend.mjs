const ACTIVE=new Set(["RUNNING","AT_STATION","HALTED","IN_TRANSIT"]);
const stations={BVI:"Borivali",KSB:"Kosamba",ST:"Surat",BRC:"Vadodara",ADI:"Ahmedabad",BL:"Valsad",NVS:"Navsari",BH:"Bharuch",DRD:"Dahanu Road",BCT:"Mumbai Central",MMCT:"Mumbai Central",BDTS:"Bandra Terminus",VAPI:"Vapi",ANND:"Anand",ND:"Nadiad",SBIB:"Sabarmati",ASV:"Asarva",VT:"Vatva"};
const MAX_DAY=1000,MAX_MONTH=30000;
const PRIORITY=["22961","12009","12931","12933","19017","22953"];
const validNum=x=>typeof x==="number"&&Number.isFinite(x);
const safeText=(x,max=60)=>typeof x==="string"?x.slice(0,max):null;
function dateMs(x){if(typeof x!=="string"||!/(Z|[+-]\d\d:\d\d)$/.test(x))return null;const v=Date.parse(x);return Number.isFinite(v)?v:null}
export function normalize(payload,id,now){
 const d=payload?.data;if(payload?.success!==true||!d||String(d.train_number)!==id)throw Error("invalid identity");
 const status=safeText(d.status,30)?.toUpperCase()||"UNKNOWN";
 const observed=dateMs(d.freshness?.last_reported_at||d.last_reported_at);
 const coordinates=validNum(d.latitude)&&validNum(d.longitude)&&Math.abs(d.latitude)<=90&&Math.abs(d.longitude)<=180;
 const row={status,received_at:now,observed_at:observed?new Date(observed).toISOString():null,journey_date:safeText(d.journey_date,10),speed_kmph:validNum(d.speed_kmph)&&d.speed_kmph>=0?d.speed_kmph:null,speed_basis:d.speed_basis==="estimated"?"estimated":d.speed_basis==="stationary"?"stationary":"unknown",delay_minutes:validNum(d.delay_minutes)?d.delay_minutes:null,next_station:stations[d.next_station_code]||safeText(d.next_station_code,12),eta_next:dateMs(d.next_stop?.eta)!==null?d.next_stop.eta:null};
 if(ACTIVE.has(status)&&coordinates&&observed&&observed<=now&&now-observed<=600000){
   if(d.latitude>=18.8&&d.latitude<=23.2&&d.longitude>=72.45&&d.longitude<=73.45){row.latitude=d.latitude;row.longitude=d.longitude}
   else row.outside=true;
 }
 return row;
}
export function display(catalog,row,now){
 const t={...catalog,status:"CATALOG",location:"unavailable"};
 if(!row||!Number.isFinite(row.received_at)||now-row.received_at>1200000)return t;
 t.status=row.status; t.journey_date=row.journey_date;t.next_station=row.next_station;t.eta_next=row.eta_next;
 const observation=dateMs(row.observed_at);
 const age=observation===null?null:Math.floor((now-observation)/1000);
 if(ACTIVE.has(row.status)&&age!==null&&age>=0&&age<=600){
  t.speed_kmph=row.speed_kmph;t.speed_basis=row.speed_basis;t.delay_minutes=row.delay_minutes;
  if(Number.isFinite(row.latitude)&&Number.isFinite(row.longitude)){t.latitude=row.latitude;t.longitude=row.longitude;t.age_seconds=age;t.observed_at=row.observed_at;t.location=age<=120?"reported":"stale"}
  else if(row.outside)t.location="outside";
 }
 return t;
}
const reserveSql=`INSERT INTO attempts(id,train,at,outcome)
 SELECT ?,?,?,'pending'
 WHERE (SELECT COUNT(*) FROM attempts WHERE at>=?) < ?
 AND (SELECT COUNT(*) FROM attempts WHERE at>=?) < ?
 AND NOT EXISTS(SELECT 1 FROM attempts WHERE train=? AND at>=?)
 AND NOT EXISTS(SELECT 1 FROM attempts WHERE (outcome='auth' AND at>=?) OR (outcome='rate' AND at>=?))
 AND NOT EXISTS(SELECT 1 FROM attempts WHERE train=? AND outcome='error' AND at>=?)`;
async function reserve(db,train,now,interval,uuid){
 const t=Math.floor(now/1000);
 const r=await db.prepare(reserveSql).bind(uuid,train,t,t-86400,MAX_DAY,t-30*86400,MAX_MONTH,train,t-interval,t-3600,t-900,train,t-300).run();
 return r.meta.changes===1;
}
const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
const memoryCache=new Map();
function cacheKey(url,id){return new Request(new URL("/_internal/cache/railcore-v1/"+id,url).href)}
async function cached(cache,url,id){
 const local=memoryCache.get(id);
 if(local&&Date.now()-local.received_at<=600000)return local;
 memoryCache.delete(id);
 try{const hit=await cache.match(cacheKey(url,id));return hit?await hit.json():null}catch{return null}
}
async function save(cache,url,id,row){
 memoryCache.set(id,row);
 try{await cache.put(cacheKey(url,id),new Response(JSON.stringify(row),{headers:{"Content-Type":"application/json","Cache-Control":"public, max-age=600"}}))}catch{}
}
export function candidates(catalog,target,now){
 const start=(Math.floor(now/600000)*3)%catalog.length;
 const rotation=[0,1,2].map(i=>catalog[(start+i)%catalog.length].id);
 // Selected service is first. Unselected services are sampled at a slower rate.
 return [...new Set([target,...PRIORITY,...rotation].filter(Boolean))];
}
export async function api(request,env,catalog,dependencies={}){
 const url=new URL(request.url),now=dependencies.now??Date.now();
 if(url.pathname==="/health")return json({ok:true,configured:Boolean(env.RAILCORE_KEY),budget_ready:Boolean(env.DB)});
 if(url.pathname!=="/api/trains"||request.method!=="GET")return json({error:"Not found"},404);
 const id=url.searchParams.get("train"),ids=new Set(catalog.map(t=>t.id));
 if(id&&!ids.has(id))return json({error:"Unknown train"},400);
 if(!env.RAILCORE_KEY||!env.DB)return json({mode:"unavailable",verified:false,trains:catalog.map(t=>display(t,null,now)),issue:"Live connection or request budget is not configured."});
 const cache=dependencies.cache??globalThis.caches?.default;
 for(const [id,row] of memoryCache)if(now-row.received_at>600000)memoryCache.delete(id);
 const transport=dependencies.fetch??fetch;
 const wanted=candidates(catalog,id,now);
 let recent=[],lastAttempts=new Map();
 try{
  const result=await env.DB.prepare("SELECT train,MAX(at) AS latest FROM attempts WHERE outcome='ok' AND at>=? GROUP BY train ORDER BY latest DESC LIMIT 24").bind(Math.floor(now/1000)-600).all();
  recent=result.results.map(x=>x.train).filter(x=>ids.has(x));
  const a=await env.DB.prepare("SELECT train,MAX(at) AS latest FROM attempts WHERE at>=? GROUP BY train").bind(Math.floor(now/1000)-900).all();
  lastAttempts=new Map(a.results.map(x=>[x.train,x.latest]));
 }catch{return json({mode:"unavailable",verified:false,trains:catalog.map(t=>display(t,null,now)),issue:"Request budget database unavailable. No provider calls made."});}
 const cacheIds=[...new Set([...wanted,...recent])].slice(0,20);
 const rows=new Map(await Promise.all(cacheIds.map(async train=>[train,await cached(cache,request.url,train)])));
 let issue=null,success=false;
 let attempted=0;
 // Sequential batches of two avoid a burst of provider calls.
 for(let i=0;i<wanted.length;i+=2){
   await Promise.all(wanted.slice(i,i+2).map(async train=>{
    const old=rows.get(train),interval=ACTIVE.has(old?.status)?(train===id?120:300):900;
    // An unobserved selected service can be checked every five minutes.
    const gate=old?interval:(train===id?300:900);
    if(old&&now-old.received_at<gate*1000)return;
    if(lastAttempts.has(train)&&now/1000-lastAttempts.get(train)<gate)return;
    if(attempted>=4)return;attempted++;
    const uuid=crypto.randomUUID();let outcome="error";
    try{
     if(!await reserve(env.DB,train,now,gate,uuid))return;
    }catch{issue="Request budget unavailable. Live requests paused.";return}
    try{
     const response=await transport("https://ir.railcore.tech/v1/trains/"+train+"/live",{headers:{"X-RailCore-Key":env.RAILCORE_KEY,"Accept":"application/json"},signal:AbortSignal.timeout(10000),cache:"no-store"});
     if(response.status===401||response.status===403){outcome="auth";issue="RailCore authentication rejected.";return}
     if(response.status===429){outcome="rate";issue="RailCore rate limit reached. Updates paused.";return}
     if(!response.ok){issue="Some train reports are unavailable.";return}
     const row=normalize(await response.json(),train,dependencies.now??Date.now());
     outcome="ok";rows.set(train,row);success=true;
     await save(cache,request.url,train,row);
    }catch{issue="Some train reports are unavailable."}
    finally{try{await env.DB.prepare("UPDATE attempts SET outcome=? WHERE id=?").bind(outcome,uuid).run()}catch{issue="Request budget state unavailable."}}
   }));
   if(issue?.includes("authentication")||issue?.includes("rate limit"))break;
 }
 // Only usage metadata is durable. Drop old attempt records on a demand-driven basis.
 try{await env.DB.prepare("DELETE FROM attempts WHERE at<?").bind(Math.floor(now/1000)-31*86400).run()}catch{}
 const trains=catalog.map(t=>display(t,rows.get(t.id),Date.now()));
 const verified=success||[...rows.values()].some(Boolean)||recent.length>0;
 return json({mode:"live",verified,trains,issue,updated_at:new Date().toISOString()});
}
