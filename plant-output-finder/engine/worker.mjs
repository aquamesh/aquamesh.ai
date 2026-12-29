import {loadPyodide} from '../pyodide/pyodide.mjs';
let ready;
const boot=()=>ready??=(async()=>{const py=await loadPyodide({indexURL:new URL('../pyodide/',import.meta.url).href});py.FS.mkdirTree('/app');py.FS.mkdirTree('/in');
for(const f of ['replay.py','replay.html','web.py']){const r=await fetch(new URL(f,import.meta.url));if(!r.ok)throw Error('Could not load '+f);py.FS.writeFile('/app/'+f,new Uint8Array(await r.arrayBuffer()))}
py.runPython("import sys;sys.path.insert(0,'/app');import web");return py})().catch(e=>{ready=null;throw e});
let q=Promise.resolve();
onmessage=({data:{id,name,arg,file}})=>{q=q.then(async()=>{try{const py=await boot();if(file)py.FS.writeFile(name==='hist'?'/in/h':'/in/l',new Uint8Array(await file.arrayBuffer()));const f=py.runPython('web.call');const o=f(name,arg?JSON.stringify(arg):'');f.destroy();postMessage({id,...JSON.parse(o)})}catch(e){postMessage({id,ok:false,error:'Something went wrong in the calculator. '+String(e.message||e).trim().split('\n').pop()})}})};
