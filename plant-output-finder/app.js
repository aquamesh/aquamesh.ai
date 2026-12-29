const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt=x=>x==null?'?':Math.abs(x)>=100?Math.round(x).toLocaleString('en-US'):String(+x.toPrecision(3));
let W,n=0;const wait={};
function ask(name,arg,file){if(!W){W=new Worker('engine/worker.mjs',{type:'module'});W.onmessage=({data})=>{wait[data.id]?.(data);delete wait[data.id]};W.onerror=()=>{for(const k in wait){wait[k]({ok:false,error:'The calculator could not load. Try a current version of Chrome, Edge, Safari or Firefox.'});delete wait[k]}W=null}}
return new Promise(r=>{wait[++n]=r;W.postMessage({id:n,name,arg,file})})}
const S={tags:[],order:null,first:'',log:null,line:[],extra:[],side:[],busy:0};
const say=(id,t,bad)=>{const e=$(id);e.textContent=t||'';e.className='msg'+(bad?' bad':'')};

/* line rows */
let uid=0;const step=(o={})=>({t:'step',id:'S'+(++uid),name:'',tag:'',...o}),tank=(o={})=>({t:'tank',id:'T'+(++uid),name:'',tag:'',vol:'',...o});
const nums=()=>S.tags.filter(t=>!t.text);
const hint=tag=>{const t=S.tags.find(x=>x.tag===tag);return !tag?'':!t?'Not in your file':t.text?'This column has no numbers':`Usually ${fmt(t.mid)}, from ${fmt(t.lo)} to ${fmt(t.hi)}`};
const inp=(l,k,v,x='')=>`<label><span>${l}</span><input data-k="${k}" value="${esc(v)}" ${x}></label>`;
const sens=(l,k,v)=>`<label><span>${l}</span><input data-k="${k}" list="tags" value="${esc(v)}" placeholder="Pick a sensor" autocomplete="off"><small data-h="${k}">${esc(hint(v))}</small></label>`;
const sel=(l,k,v,o)=>`<label><span>${l}</span><select data-k="${k}">${o.map(([a,b])=>`<option value="${esc(a)}"${a===v?' selected':''}>${esc(b)}</option>`).join('')}</select></label>`;
const cut='<button type="button" class="x" data-x aria-label="Remove">Remove</button>';
function draw(){
 $('line').innerHTML=S.line.map((r,i)=>`<li class="row ${r.t}" data-i="${i}"><b class="kind">${r.t==='step'?'Step':'Tank'}</b>${inp('Name','name',r.name,`placeholder="${r.t==='step'?'Pasteurizer':'Filler feed'}"`)}${sens(r.t==='step'?'Speed or flow sensor':'Level sensor','tag',r.tag)}${r.t==='tank'?inp('Size when full','vol',r.vol,'inputmode="decimal" placeholder="Optional"'):'<i></i>'}${cut}</li>`).join('');
 const st=S.line.filter(r=>r.t==='step').map(r=>[r.id,r.name||'Unnamed step']);
 $('extra').innerHTML=S.extra.map((r,i)=>`<li class="row ex" data-i="${i}">${sens('Sensor','tag',r.tag)}${inp('What to call it','name',r.name,'placeholder="Cooling water"')}${sel('It affects','step',r.step,st)}${sel('What it is','kind',r.kind,[['settings','A setting we choose'],['utilities','A supply with a limit'],['health_tags','A sign of machine wear']])}${r.kind==='utilities'?sel('Limit is a','lim',r.lim,[['max','Maximum'],['min','Minimum']])+inp('Limit','val',r.val,'inputmode="decimal"'):''}${inp('Unit','unit',r.unit,'placeholder="°F"')}${cut}</li>`).join('');
 $('side').innerHTML=S.side.map((r,i)=>`<li class="row ex" data-i="${i}">${inp('Name','name',r.name)}${sens('Level sensor','tag',r.tag)}${inp('Size when full','vol',r.vol,'inputmode="decimal"')}${sens('Flow in','in',r.in)}${sens('Flow out','out',r.out)}${cut}</li>`).join('');
 drawLog()}
for(const [id,k] of [['line','line'],['extra','extra'],['side','side']]){const e=$(id);
 e.addEventListener('input',v=>{const li=v.target.closest('li'),f=v.target.dataset.k;if(!li||!f)return;S[k][li.dataset.i][f]=v.target.value.trim();const h=li.querySelector(`[data-h="${f}"]`);if(h)h.textContent=hint(v.target.value.trim())});
 e.addEventListener('change',v=>{if(['kind','name'].includes(v.target.dataset.k)&&(k==='line'||v.target.dataset.k==='kind'))setTimeout(redraw)});
 e.addEventListener('click',v=>{if('x' in v.target.dataset){S[k].splice(v.target.closest('li').dataset.i,1);draw()}})}
// redraw without losing the reader's place
function redraw(){const a=document.activeElement,li=a?.closest?.('li'),p=li&&[li.parentElement.id,li.dataset.i,a.dataset.k];draw();if(p)$(p[0]).querySelector(`li[data-i="${p[1]}"] [data-k="${p[2]}"]`)?.focus()}
$('addstep').onclick=()=>{S.line.push(step());draw()};$('addtank').onclick=()=>{S.line.push(tank());draw()};
$('addextra').onclick=()=>{S.extra.push({tag:'',name:'',step:S.line.find(r=>r.t==='step')?.id,kind:'settings',lim:'max',val:'',unit:''});draw()};$('addside').onclick=()=>{S.side.push({id:'X'+(++uid),name:'',tag:'',vol:'',in:'',out:''});draw()};

/* downtime log */
const guess=(h,re)=>h.findIndex(x=>re.test(x));
const TYPES=[['stop','A stop'],['cleaning','Cleaning'],['planned','Planned downtime'],['no_orders','No orders']];
const typeOf=s=>/clean|cip|wash|sanit|rinse/i.test(s)?'cleaning':/no[_ ]?(order|demand|sched)/i.test(s)?'no_orders':/plan|holiday|changeover|maint.*sched|\bpm\b/i.test(s)&&!/unplan/i.test(s)?'planned':'stop';
function setLog(v){const h=v.head;S.log={...v,m:{start:guess(h,/start|begin|from|down.*at/i),end:guess(h,/\bend|stop.*time|finish|\bto\b|until|up.*at/i),mins:guess(h,/dur|min/i),step:guess(h,/step|equip|machine|asset|unit|line|area/i),reason:guess(h,/reason|cause|desc|comment|note|fault/i),type:guess(h,/^type$|categ|class/i)},steps:{},types:{}}}
const count=(i)=>{const c=new Map;if(i>=0)for(const r of S.log.rows){const v=(r[i]||'').trim();if(v)c.set(v,(c.get(v)||0)+1)}return [...c].sort((a,b)=>b[1]-a[1])};
function drawLog(){const L=S.log,e=$('logbox');e.hidden=!L;if(!L)return;const o=[['-1','Not in my log'],...L.head.map((h,i)=>[String(i),h||'Column '+(i+1)])];
 const st=S.line.filter(r=>r.t==='step');const eq=count(L.m.step);const ty=count(L.m.type>=0?L.m.type:L.m.reason);
 for(const [v] of eq)if(!(v in L.steps)||L.steps[v]===''){const a=v.toLowerCase();L.steps[v]=st.find(s=>s.name&&(s.name.toLowerCase()===a||s.id.toLowerCase()===a))?.id||''}
 for(const [v] of ty)L.types[v]??=typeOf(v);
 $('logcols').innerHTML=[['start','Start time'],['end','End time'],['mins','Minutes stopped'],['step','Equipment'],['reason','Reason'],['type','Type of stop']].map(([k,l])=>sel(l,k,String(L.m[k]),o)).join('');
 $('logsteps').innerHTML=eq.slice(0,40).map(([v,c])=>`<label class="map"><span>${esc(v)} <em>${c}</em></span><select data-s="${esc(v)}"><option value="">Choose a step</option>${st.map(s=>`<option value="${s.id}"${L.steps[v]===s.id?' selected':''}>${esc(s.name||'Unnamed step')}</option>`).join('')}<option value="-"${L.steps[v]==='-'?' selected':''}>Not on this line</option></select></label>`).join('');
 $('logtypes').innerHTML=ty.slice(0,40).map(([v,c])=>`<label class="map"><span>${esc(v)} <em>${c}</em></span><select data-t="${esc(v)}">${TYPES.map(([a,b])=>`<option value="${a}"${L.types[v]===a?' selected':''}>${b}</option>`).join('')}</select></label>`).join('')}
$('logbox').addEventListener('change',e=>{const d=e.target.dataset;if('s' in d)S.log.steps[d.s]=e.target.value;else if('t' in d)S.log.types[d.t]=e.target.value;else if(d.k){S.log.m[d.k]=+e.target.value;if(d.k==='step')S.log.steps={};if(d.k==='type'||d.k==='reason')S.log.types={};drawLog()}});

/* files */
async function takeHist(f){if(f.size>150e6)return say('hmsg','This file is over 150 MB, which is too big for a browser. Export fewer sensors, or one reading every 5 minutes.',1);
 say('hmsg',W?'Reading your file…':'Loading the calculator and reading your file. The first time takes a few seconds…');const r=await ask('hist',null,f);if(!r.ok)return say('hmsg',r.error,1);const v=r.v;S.tags=v.tags;S.first=v.first;S.horder=v.order;order();
 $('tags').innerHTML=nums().map(t=>`<option value="${esc(t.tag)}">${esc(hint(t.tag))}</option>`).join('');
 const p=S.tags.filter(t=>t.text||t.n);$('prod').innerHTML='<option value="">None, or only one product</option>'+S.tags.map(t=>`<option value="${esc(t.tag)}">${esc(t.tag)}</option>`).join('');const g=p.find(t=>/prod|sku|recipe|grade|batch|brand/i.test(t.tag));if(g&&g.n<200)$('prod').value=g.tag;
 say('hmsg',`${f.name}: ${nums().length} sensors, ${v.rows.toLocaleString('en-US')} readings, ${v.first} to ${v.last}`);if(!S.line.length)S.line=[step(),tank(),step()];$('setup').hidden=false;draw();return true}
async function takeLog(f){say('lmsg','Reading your log…');const r=await ask('log',null,f);if(!r.ok)return say('lmsg',r.error,1);setLog(r.v);S.lorder=r.v.order;order();say('lmsg',`${f.name}: ${r.v.rows.length.toLocaleString('en-US')} entries`);drawLog();return true}
function order(){const a=[S.horder,S.lorder].filter(Boolean),k=a.find(x=>x!=='ask');$('dates').hidden=!a.length;if(k)$('order').value=k;else if(a.length)$('order').value='';}
$('hist').onchange=e=>e.target.files[0]&&takeHist(e.target.files[0]);$('log').onchange=e=>e.target.files[0]&&takeLog(e.target.files[0]);
for(const [z,f] of [['hz',takeHist],['lz',takeLog]]){const e=$(z);e.ondragover=v=>{v.preventDefault();e.classList.add('over')};e.ondragleave=()=>e.classList.remove('over');e.ondrop=v=>{v.preventDefault();e.classList.remove('over');v.dataTransfer.files[0]&&f(v.dataTransfer.files[0])}}

/* sample */
$('sample').onclick=async()=>{const b=$('sample');b.disabled=true;say('hmsg','Loading the sample plant…');try{const get=async p=>{const r=await fetch('sample/'+p);if(!r.ok)throw 0;return new File([await r.blob()],p)};const [h,l,p]=await Promise.all([get('historian.csv'),get('downtime-log.csv'),fetch('sample/plant.json').then(r=>r.json())]);S.line=[];S.extra=[];S.side=[];
 const byT=Object.fromEntries(p.tanks.map(t=>[t.id,t])),used=new Set;for(const s of p.steps){S.line.push(step({id:s.id,name:s.name,tag:s.rate_tag}));if(s.to){used.add(s.to);const t=byT[s.to];S.line.push(tank({id:t.id,name:t.name,tag:t.level_tag,vol:String(t.volume)}))}for(const k of ['settings','utilities','health_tags'])for(const y of s[k]||[])S.extra.push({tag:y.tag,name:y.name,step:s.id,kind:k,lim:'min' in y?'min':'max',val:String(y.max??y.min??''),unit:y.unit||''})}
 S.side=p.tanks.filter(t=>!used.has(t.id)).map(t=>({id:t.id,name:t.name,tag:t.level_tag,vol:String(t.volume),in:t.in[0],out:t.out[0]}));S.sample=p;
 $('pname').value=p.name;$('unit').value=p.output_unit;$('per').value=p.rate_per;$('clean').value=p.steps.at(-1).cleaning_standard_min;$('more').open=true;
 if(await takeHist(h)&&await takeLog(l)){draw();$('setup').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})}}catch{say('hmsg','The sample could not load. Check your connection and try again.',1)}b.disabled=false};

/* run */
function spec(){const bad=m=>{throw Error(m)},num=(v,w)=>{if(v===''||v==null)return;const x=+String(v).replace(/,/g,'');if(!(x>0))bad(`${w} needs to be a number above zero.`);return x},has=(t,w)=>{if(!t)bad(`Pick a sensor for ${w}.`);const f=S.tags.find(x=>x.tag===t);if(!f)bad(`"${t}" (${w}) isn't a sensor in your file.`);if(f.text)bad(`"${t}" (${w}) has no numbers in it.`);return t};
 if(!S.tags.length)bad('Add your sensor file first.');if(!$('dates').hidden&&!$('order').value)bad('Choose how your dates are written. They can be read two ways.');
 const L=S.line,st=L.filter(r=>r.t==='step');if(st.length<1)bad('Add at least one step.');if(L.at(-1).t!=='step')bad('The line needs to end with a step, such as a filler or packer.');
 L.forEach((r,i)=>{if(!r.name)bad(`Give every step and tank a name. Row ${i+1} has none.`);if(r.t==='tank'&&L[i+1]?.t==='tank')bad(`${r.name} and ${L[i+1].name||'the next tank'} are side by side. Add the step between them, or keep only one.`)});
 const names=[...L,...S.side].map(r=>r.name.toLowerCase()),dup=names.find((x,i)=>x&&names.indexOf(x)!==i);if(dup)bad(`Two rows are both called "${dup}". Give each its own name.`);
 const steps=[],tanks=[];L.forEach((r,i)=>{const w=r.name;if(r.t==='tank'){const v=num(r.vol,`The size of ${w}`);tanks.push({id:r.id,name:w,level_tag:has(r.tag,w),...(v&&{volume:v})});return}
 const o={id:r.id,name:w,rate_tag:has(r.tag,w)};if(L[i-1]?.t==='tank')o.from=L[i-1].id;if(L[i+1]?.t==='tank')o.to=L[i+1].id;
 for(const x of S.extra.filter(x=>x.step===r.id&&(x.tag||x.name))){const q={tag:has(x.tag,x.name||'an extra sensor'),name:x.name||x.tag,unit:x.unit||''};if(x.kind==='utilities'){const v=+String(x.val).replace(/,/g,'');if(x.val===''||!isFinite(v))bad(`Add the limit for ${q.name}, or remove it.`);q[x.lim]=v}(o[x.kind]??=[]).push(q)}
 if(i===L.length-1){o.final=true;const c=num($('clean').value,'Standard cleaning time');if(c)o.cleaning_standard_min=c}steps.push(o)});
 for(const r of S.side){if(!r.tag&&!r.name)continue;if(!r.name)bad('Give every side tank a name.');const v=num(r.vol,`The size of ${r.name}`);if(!v)bad(`Add the size of ${r.name}. It's needed to check that the flows add up.`);tanks.push({id:r.id,name:r.name,level_tag:has(r.tag,r.name),volume:v,in:r.in?[has(r.in,r.name+', flow in')]:[],out:r.out?[has(r.out,r.name+', flow out')]:[]})}
 const u=$('unit').value.trim()||'units';return {name:$('pname').value.trim()||'My line',output_unit:u,rate_per:$('per').value,...($('prod').value&&{product_tag:$('prod').value}),steps,tanks,not_connected:S.sample&&$('pname').value===S.sample.name?S.sample.not_connected:[]}}
const CHECK={stop:'Look up the worst dates. Do the stops cluster by product, shift, supplier, or time since the last changeover?',clean_over:'Compare a long clean with a normal one, phase by phase. Waiting on a valve, water, temperature or lab release is common. Shorten the wait, never the validated wash.',utility:'Do the bad hours follow weather, time of day, or another big user? Then check the exchanger, pump and tower or boiler.',slow:'Compare the settings on a fast day and a slow day for the same product. Then look for fouling, wear, or an old operator limit.',capacity:'Has it ever run faster, on any product? If so, find out what was different.',supply:'Compare delivery times with the hours the first tank was empty.',downstream:'Look at the next step first. This one was waiting on it.',unknown:'Find which step or tank has no meter. That is the reading you need.'};
let last;
$('go').onclick=async()=>{if(S.busy)return;let sp;try{sp=spec()}catch(e){return say('gmsg',e.message,1)}
 if(S.log){const m=S.log.m;if(m.start<0||(m.end<0&&m.mins<0)||m.step<0)return say('gmsg','Tell us which log columns hold the start, the end (or minutes stopped) and the equipment. Or remove the log.',1);const miss=count(m.step).filter(([v])=>!S.log.steps[v]);if(miss.length)return say('gmsg',`Choose a step for "${miss[0][0]}" from your log, or pick "Not on this line".`,1)}
 S.busy=1;$('go').disabled=true;say('gmsg','Going through every hour. This usually takes under a minute…');const l=S.log&&{...S.log.m,steps:S.log.steps,types:S.log.types};const r=await ask('run',{spec:sp,log:l,order:$('order').value||null,first:S.first,sold:$('sold').value});S.busy=0;$('go').disabled=false;if(!r.ok)return say('gmsg',r.error,1);say('gmsg','');last=r.v;show(r.v)};
function show({results:d,html}){const t=d.lost_output.find(r=>r.kind!=='cleaning');$('result').hidden=false;$('first').innerHTML=d.summary.little_held_back||!t?`<h3>This line runs close to its best</h3><p>Little was held back. More orders, or new equipment, would matter more than fixing stops.</p>`:`<h3>Look at this first: ${esc(t.cause)}, ${esc(t.step_name)}</h3><p>It accounts for ${Math.round(t.share*100)}% of the output held back. ${CHECK[t.kind]||CHECK.unknown}</p>${$('sold').value==='no'?'<p>You said you can\'t sell more right now, so extra output may not be worth chasing yet.</p>':''}`;
 const f=$('replay');f.onload=()=>{const b=f.contentDocument.documentElement,s=()=>f.style.height=f.contentDocument.body.scrollHeight+4+'px';s();new ResizeObserver(s).observe(f.contentDocument.body)};f.srcdoc=html;$('result').scrollIntoView();$('result').focus({preventScroll:true})}
const save=(t,n,ty)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:ty}));a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9e3)};
$('dl').onclick=()=>save(last.html,'what-held-output-back.html','text/html');
$('dropLog').onclick=()=>{S.log=null;S.lorder=null;$('log').value='';say('lmsg','');order();drawLog()};
const v=$('film');if(!matchMedia('(prefers-reduced-motion:reduce)').matches)v.play().catch(()=>{});
