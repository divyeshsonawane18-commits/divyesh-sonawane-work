'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={overview:'MAP',simulator:'ITS',brief:'BA',jatra:'JA',eval:'AE',rail:'RS',trainmap:'TM',funlearn:'FT'};
let p=projects[0],selected=null,query='',optional=true,zoom=1,trace=-1,view='diagram',feed=null,feedError=false;
const NW=184,NH=76,DX=230,DY=145,MX=29,MY=39;
function source(n){if(n.doc)return n.doc;const repo=n.repo||p.repo;return GH+'/'+repo+'/blob/'+(reviewedRevisions[repo]||'main')+'/'+n.file+(n.line?'#L'+n.line:'')}
function activeEdges(){return p.edges.filter(e=>optional||!e.optional)}
function getNode(id){return p.nodes.find(n=>n.id===id)}
function point(n){return{x:MX+n.x*DX,y:MY+n.y*DY}}
function criteria(n){return !query||[n.title,n.desc,n.kind,n.file,n.repo||p.repo].some(v=>String(v??'').toLowerCase().includes(query))}
function dimensions(){return{w:MX*2+NW+Math.max(...p.nodes.map(n=>n.x))*DX,h:MY*2+NH+Math.max(...p.nodes.map(n=>n.y))*DY}}
function nav(){ $('nav').innerHTML=projects.map(x=>'<button class="nav-btn '+(x.id===p.id?'active':'')+'" data-project="'+x.id+'" '+(x.id===p.id?'aria-current="page"':'')+'><span class="nav-icon">'+icons[x.id]+'</span><span><b>'+esc(x.id==='overview'?'Portfolio overview':x.name)+'</b><small>'+esc(x.id==='overview'?'Code and product maps':x.tag)+'</small></span></button>').join('');
 $('nav').querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>choose(b.dataset.project)));
}
function choose(id,fromHash=false){const next=projects.find(x=>x.id===id);if(!next)return;p=next;selected=null;trace=-1;query='';$('search').value='';view='diagram';optional=$('optional').checked; if(!fromHash)history.replaceState(null,'','#'+id);nav();renderHeader();renderFreshness();renderLegends();renderNotes();renderTabs();fitZoom();renderGraph();renderFiles();inspect();updateTrace();}
function renderHeader(){document.querySelector('.ins-top span:last-child').textContent=p.caseUrl?'Product map':p.id==='overview'?'Overview':'Source-backed'; $('crumb').textContent=p.id==='overview'?'Engineering projects':p.name;$('heading').textContent=p.name;$('summary').textContent=p.summary;const demo=$('demo-link');demo.hidden=!p.demo;if(p.demo){demo.href=p.demo}else demo.removeAttribute('href');const a=$('repo-link');a.href=p.id==='rail'?GH+'/divyesh-sonawane-work/tree/11a114a5427f1da4dbbcdd3057e43f328b79b2d2/projects/RailScope':p.repo?GH+'/'+p.repo:GH;a.textContent=p.demo?'View on GitHub':p.repo?'View repository on GitHub':'View GitHub profile';if(p.caseUrl){a.href=p.site||p.caseUrl;a.textContent=p.site?'Open TrainMap India':'Read lesson walkthrough'}$('meta').innerHTML=[p.version,...p.stack].map(s=>'<span class="chip">'+esc(s)+'</span>').join('');$('metrics').innerHTML=p.metrics.map(([v,l])=>'<div class="metric"><strong>'+esc(v)+'</strong><span>'+esc(l)+'</span></div>').join('')}
function renderLegends(){let used=[...new Set(p.nodes.map(n=>n.kind))];$('legend').innerHTML=used.map(k=>'<span><i style="--c:'+kinds[k][1]+'"></i>'+esc(kinds[k][0])+'</span>').join('')+(p.edges.some(e=>e.optional)?'<span><b class="dash"></b>Optional / conditional</span>':'')}
function renderNotes(){$('notes').innerHTML=p.notes.map(([h,d])=>'<article class="note"><h3>'+esc(h)+'</h3><p>'+esc(d)+'</p></article>').join('')}
function fitZoom(){const d=dimensions();const available=$('viewport').clientWidth||700;zoom=Math.min(1.15,Math.max(.64,(available-18)/d.w));}
function setZoom(v){zoom=Math.max(.5,Math.min(1.5,v));layout();}
function layout(){const d=dimensions();const vp=$('viewport');const canvas=$('canvas');const space=$('canvas-space');let sw=Math.max(vp.clientWidth,d.w*zoom),sh=Math.max(430,d.h*zoom);space.style.width=sw+'px';space.style.height=sh+'px';canvas.style.width=d.w+'px';canvas.style.height=d.h+'px';canvas.style.left=Math.max(0,(sw-d.w*zoom)/2)+'px';canvas.style.top=Math.max(0,(sh-d.h*zoom)/2)+'px';canvas.style.transform='scale('+zoom+')';$('zoom-num').textContent=Math.round(zoom*100)+'%';}
function wireGeom(a,b){let f=point(a),t=point(b),x1,y1,x2,y2,d,lx,ly;
 const dx=t.x-f.x,dy=t.y-f.y;
 if(Math.abs(dx)>Math.abs(dy)||Math.abs(dx)===Math.abs(dy)){
   const right=dx>=0;x1=f.x+(right?NW:0);y1=f.y+NH/2;x2=t.x+(right?0:NW);y2=t.y+NH/2;
   let mid=(x1+x2)/2;d='M '+x1+' '+y1+' C '+mid+' '+y1+', '+mid+' '+y2+', '+x2+' '+y2;lx=mid;ly=Math.abs(y2-y1)<5?y1-8:(y1+y2)/2-7;
 }else if(dx===0){
   const down=dy>0;x1=f.x+NW/2;y1=f.y+(down?NH:0);x2=t.x+NW/2;y2=t.y+(down?0:NH);let mid=(y1+y2)/2;
   if(p.edges.some(e=>e.from===b.id&&e.to===a.id)){const shift=down?-23:23;x1+=shift;x2+=shift;}
   d='M '+x1+' '+y1+' C '+x1+' '+mid+', '+x2+' '+mid+', '+x2+' '+y2;lx=x1+7;ly=mid-5;
 }else{
   const down=dy>0;x1=f.x+NW/2;y1=f.y+(down?NH:0);x2=t.x+NW/2;y2=t.y+(down?0:NH);let mid=(y1+y2)/2;d='M '+x1+' '+y1+' C '+x1+' '+mid+', '+x2+' '+mid+', '+x2+' '+y2;lx=(x1+x2)/2;ly=mid-7;
 }
 return {d,lx,ly,anchor:dx===0?'start':'middle'};
}
function renderGraph(){const d=dimensions();const canvas=$('canvas');let edges=activeEdges();let svg='<svg class="wires" width="'+d.w+'" height="'+d.h+'" viewBox="0 0 '+d.w+' '+d.h+'" aria-hidden="true"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10Z" fill="#8aa0b2"/></marker><marker id="arrow-active" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10Z" fill="#79e2ca"/></marker></defs>';
 for(const e of edges){const a=getNode(e.from),b=getNode(e.to),g=wireGeom(a,b),match=!query||criteria(a)||criteria(b),act=selected===e.from||selected===e.to;svg+='<path class="wire '+(e.optional?'optional ':'')+(act?'active ':'')+(!match?'dimmed':'')+'" d="'+g.d+'" marker-end="url(#arrow'+(act?'-active':'')+')" />';if(e.label&&match)svg+='<text class="edge-label" x="'+g.lx+'" y="'+g.ly+'" text-anchor="'+g.anchor+'">'+esc(e.label)+'</text>';}
 svg+='</svg>';canvas.innerHTML=svg+p.nodes.map(n=>{let pt=point(n),k=kinds[n.kind],m=criteria(n);return '<button class="node '+(selected===n.id?'selected ':'')+(!m?'dimmed':query?'match':'')+'" data-node="'+n.id+'" style="left:'+pt.x+'px;top:'+pt.y+'px;--node-color:'+k[1]+'" aria-label="'+esc(n.title+', '+k[0])+'" aria-pressed="'+(selected===n.id)+'"><span class="glyph" aria-hidden="true">'+k[2]+'</span><span><span class="name">'+esc(n.title)+'</span><small>'+esc(k[0])+'</small></span></button>'}).join('');
 canvas.querySelectorAll('.node').forEach(b=>b.onclick=()=>select(b.dataset.node,true));layout();}
function renderFiles(){let nodes=p.nodes.filter(criteria);$('files').innerHTML=nodes.length?nodes.map(n=>'<button class="file-row '+(selected===n.id?'sel':'')+'" data-node="'+n.id+'"><span><b>'+esc(n.title)+'</b><small>'+esc((n.repo?n.repo+'/':'')+n.file+(n.line?':'+n.line:''))+'</small></span><em>'+esc(kinds[n.kind][0])+'</em></button>').join(''):'<div class="empty">No matching components.</div>';$('files').querySelectorAll('button').forEach(b=>b.onclick=()=>select(b.dataset.node,true))}
function select(id,manual=false){selected=id;if(manual){trace=-1;updateTrace()}renderGraph();renderFiles();inspect();}
function inspect(){let n=getNode(selected);if(!n&&p.caseUrl){$('inspector').innerHTML='<div class="ins-kind">'+esc(p.version)+'</div><h2>'+esc(p.notes[0][0])+'</h2><p>'+esc(p.snapshot)+'</p><div class="ins-label">Explore the design</div><p>Use Start trace to follow the example, or choose a component for details.</p><a class="source" href="'+p.caseUrl+'" target="_blank" rel="noopener">Read the product notes</a>';return}if(!n){$('inspector').innerHTML='<div class="ins-kind"><i style="--c:#79e2ca"></i>Architecture explorer</div><h2>Explore the system</h2><p>Choose a node to see what it does, its connections and the related project notes or source.</p><div class="ins-label">Project scope</div><p>'+esc(p.snapshot)+'</p><div class="ins-label">Nodes and relationships</div><p>'+p.nodes.length+' components · '+activeEdges().length+' visible connections</p><div class="ins-label">Explore in order</div><p>'+esc(p.traceLabel?'Use Start trace to follow the driver’s actions and the response in the cab.':'Use Start trace to step through a representative request path.')+'</p><a class="source" href="'+(p.repo?GH+'/'+p.repo+'/blob/main/README.md':GH+'/divyeshsonawane18-commits/blob/main/README.md')+'" target="_blank" rel="noopener">Open project README</a>';return}
 let k=kinds[n.kind];let connections=activeEdges().filter(e=>e.from===n.id||e.to===n.id);
 $('inspector').innerHTML='<div class="ins-kind" style="color:'+k[1]+'"><i style="--c:'+k[1]+'"></i>'+esc(k[0])+'</div><h2>'+esc(n.title)+'</h2><p>'+esc(n.desc)+'</p><div class="ins-label">'+(n.doc?'Product notes':'Source file')+'</div><a class="source" href="'+esc(source(n))+'" target="_blank" rel="noopener">'+esc((n.repo?n.repo+'/':'')+n.file+(n.line?'#L'+n.line:''))+'</a>'+(connections.length?'<div class="ins-label">Connected components</div><ul class="connections">'+connections.map(e=>{let outgoing=e.from===n.id,other=getNode(outgoing?e.to:e.from);return '<li><button data-node="'+other.id+'">'+(outgoing?'To: ':'From: ')+esc(other.title)+(e.label?' · '+esc(e.label):'')+'</button></li>'}).join('')+'</ul>':'')+(n.action?'<button class="primary open-map" data-open="'+n.action+'">Open '+esc(n.title)+' architecture</button>':'');
 $('inspector').querySelectorAll('[data-node]').forEach(b=>b.onclick=()=>select(b.dataset.node,true));$('inspector').querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>choose(b.dataset.open));
}
function renderTabs(){const diagram=view==='diagram';$('diagram-tab').classList.toggle('active',diagram);$('diagram-tab').setAttribute('aria-selected',String(diagram));$('files-tab').classList.toggle('active',!diagram);$('files-tab').setAttribute('aria-selected',String(!diagram));$('viewport').classList.toggle('hidden',!diagram);$('files').style.display=diagram?'none':'block';$('zoom-tools').classList.toggle('hidden',!diagram);if(diagram)layout();}
function updateTrace(){let n=trace<0?null:getNode(p.flow[trace]);$('trace-label').innerHTML=n?'Step <b>'+(trace+1)+' / '+p.flow.length+'</b> · '+esc(n.title):(p.traceLabel||'Follow the primary request flow');$('next').textContent=trace===-1?'Start trace':trace===p.flow.length-1?'Restart':'Next step';$('back').disabled=trace<=0;$('stop').disabled=trace<0;}
function step(t){trace=t;selected=t<0?null:p.flow[t];renderGraph();renderFiles();inspect();updateTrace();if(selected&&view==='diagram'){let n=$('canvas').querySelector('[data-node="'+selected+'"]');if(n){const vp=$('viewport'),r=n.getBoundingClientRect(),v=vp.getBoundingClientRect();if(r.left<v.left||r.right>v.right){vp.scrollLeft+=r.left-v.left-(v.width-r.width)/2;}}}}
$('diagram-tab').onclick=()=>{view='diagram';renderTabs();renderGraph()};
$('files-tab').onclick=()=>{view='files';renderTabs();renderFiles()};
$('search').oninput=e=>{query=e.target.value.trim().toLowerCase();renderGraph();renderFiles()};
$('optional').onchange=e=>{optional=e.target.checked;renderGraph();inspect()};
$('minus').onclick=()=>setZoom(zoom-.1);
$('plus').onclick=()=>setZoom(zoom+.1);
$('fit').onclick=()=>{fitZoom();layout();$('viewport').scrollLeft=0;};
$('back').onclick=()=>step(Math.max(0,trace-1));
$('next').onclick=()=>step(trace===p.flow.length-1?0:trace+1);
$('stop').onclick=()=>step(-1);
window.addEventListener('resize',()=>{if(view==='diagram'){fitZoom();layout()}});
window.addEventListener('hashchange',()=>choose(location.hash.substring(1)||'overview',true));
function renderFreshness(){
 const el=$('source-status');if(p.caseUrl||p.id==='overview'){el.classList.remove('stale');el.textContent=p.caseUrl?'Product walkthrough · December 2026 · '+p.version:'Updated 25 Dec 2026 · Select a map to see its scope and release status.';return}if(p.id==='rail'){el.classList.remove('stale');el.textContent='Reviewed 23 Dec 2026 · pinned public source 11a114a · public beta';return}const names=p.repo?[p.repo]:Object.keys(reviewedRevisions).filter(n=>n!=='divyesh-sonawane-work');
 el.classList.remove('stale');
 const prefix='Reviewed '+(p.reviewed||'21 Dec 2026')+(p.repo?' · revision '+reviewedRevisions[p.repo].slice(0,7):'');
 if(p.reviewed&&(!feed||!feed.data.some(r=>r.name===p.repo))){el.textContent=prefix+' · pinned public source';return}
 if(feedError){el.textContent=prefix+' · latest revision check unavailable';return}
 if(!feed){el.textContent=prefix+' · checking saved portfolio feed';return}
 let changed=[],unknown=[];
 for(const name of names){const pr=feed.data.find(r=>r.name===name);
 const latest=pr?.commits?.filter(c=>c.url?.includes('/commit/')).sort((a,b)=>Date.parse(b.time)-Date.parse(a.time))[0];
 const sha=latest?.url?.split('/commit/')[1];
 if(!sha)unknown.push(name);else if(sha!==reviewedRevisions[name])changed.push(name);}
 const time=Number.isFinite(feed.at)?new Date(feed.at).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}):'unknown date';
 if(changed.length){el.classList.add('stale');el.textContent=prefix+' · repository changes detected: '+changed.join(', ')+' · map needs review (feed '+time+')'}
 else if(unknown.length){el.textContent=prefix+' · revision unavailable for '+unknown.join(', ')+' (feed '+time+')'}
 else{el.textContent=prefix+' · matches latest saved portfolio revision (feed '+time+')'}
}
choose(projects.some(x=>x.id===location.hash.slice(1))?location.hash.slice(1):'overview',true);
fetch('../activity.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Feed unavailable');return r.json()}).then(data=>{if(!Array.isArray(data.data))throw Error('Invalid feed');feed=data;renderFreshness()}).catch(()=>{feedError=true;renderFreshness()});
