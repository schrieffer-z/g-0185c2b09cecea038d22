'use strict';
const byId=id=>document.getElementById(id);
const groups=[...document.querySelectorAll('[data-group]')];
const video=byId('video'),pick=byId('pick'),note=byId('note'),nameInput=byId('name'),check=byId('attach-time');
const msg=s=>{byId('receipt').textContent=s};
function get(key){try{return sessionStorage.getItem('bear-review:'+key)}catch{return null}}
function put(key,value){try{if(value===null)sessionStorage.removeItem('bear-review:'+key);else sessionStorage.setItem('bear-review:'+key,value)}catch{}}
let group='T1',rows=[],catalog=null,api='',item=null,lastApi='',inflight=false,requestSerial=0;
let snapshot=false;
function stamp(s){return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')}
function draftKey(){return item.id+':'+item.sha256}
function draft(){if(item)put(draftKey(),JSON.stringify({note:note.value,attach:check.checked,request:get(draftKey()+':request')}))}
function label(x){return [x.group+' · '+x.number,x.body,x.coat].filter(Boolean).join('　')}
function controls(){pick.disabled=inflight;groups.forEach(b=>b.disabled=inflight);byId('refresh').disabled=inflight;
 byId('prev').disabled=inflight||pick.selectedIndex<=0;byId('next').disabled=inflight||pick.selectedIndex>=rows.length-1;
 for(const el of [nameInput,note,check])el.disabled=inflight;
 byId('submit').disabled=inflight||!api;byId('submit').textContent=inflight?'正在保存…':'保存到 NAS';}
function select(index,preserve=false){
 if(item&&!preserve)draft();
 const next=rows[index];if(!next){item=null;video.removeAttribute('src');video.load();return}
 pick.selectedIndex=index;
 if(preserve&&item?.id===next.id&&item.sha256===next.sha256){item=next;controls();return}
 item=next;
 video.src=next.published_video?new URL(next.published_video,location.href).href:new URL(next.video,(api||lastApi)+'/').href;
 byId('title').textContent=label(next);byId('meta').textContent=[next.groom,next.action].filter(Boolean).join(' · ');byId('task-id').textContent=next.id;
 let d={};try{d=JSON.parse(get(draftKey())||'{}')}catch{}
 note.value=d.note||'';check.checked=!!d.attach;byId('clock').textContent='0:00';
 msg(get(draftKey()+':saved')||(!api?'建议接口暂未连接，草稿会保留在本标签页。':''));controls()
}
function draw(){
 const selected=item?.id;
 rows=catalog.items.filter(x=>x.group===group);
 for(const b of groups){const g=catalog.groups.find(x=>x.id===b.dataset.group);byId('count-'+b.dataset.group).textContent=g?g.ready+' / '+g.planned:'—';b.setAttribute('aria-pressed',String(group===b.dataset.group))}
 pick.replaceChildren(...rows.map((row,i)=>new Option(label(row),String(i))));
 byId('work').hidden=!rows.length;byId('empty').hidden=!!rows.length;
 byId('empty-title').textContent=snapshot?'暂时无法连接 NAS':'等待首个成品';
 byId('empty-info').textContent=snapshot?'可以稍后刷新，重新获取当前可审阅的成品。':'通过渲染校验的动作视频会出现在这里。';
 byId('catalog-status').textContent=(snapshot?'连接中断，上次可用的渲染清单':'NAS 渲染清单')+' · '+new Date(catalog.updated).toLocaleString('zh-CN',{hour12:false});
 select(Math.max(0,rows.findIndex(x=>x.id===selected)),true);controls()
}
async function load(){
 if(inflight)return;
 const serial=++requestSerial;
 if(item)draft();
 let error;
 const locate=async url=>{const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(5500)});if(!r.ok)throw Error();const cfg=await r.json();if(!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(cfg.api))throw Error();return cfg.api};
 const readCatalog=async url=>{const r=await fetch(url+'/api/catalog',{cache:'no-store',signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error();const d=await r.json();if(!Array.isArray(d.items)||!Array.isArray(d.groups))throw Error();return d};
 const locators=['config.json','https://raw.githubusercontent.com/schrieffer-z/g-0185c2b09cecea038d22/bear-review-route/config.json'];
 const visited=new Set();
 for(const path of locators){
  try{const url=await locate(path);if(visited.has(url))continue;visited.add(url);const d=await readCatalog(url);if(serial!==requestSerial||inflight)return;api=url;lastApi=url;catalog=d;snapshot=false;draw();return}catch(e){error=e}
 }
 if(serial!==requestSerial||inflight)return;
 api='';
 if(catalog){snapshot=true;draw();return}
 try{const r=await fetch('catalog.json',{cache:'no-store'});if(!r.ok)throw error;const d=await r.json();if(serial!==requestSerial||inflight)return;catalog=d;snapshot=true;draw()}catch{if(serial===requestSerial)byId('catalog-status').textContent='暂时无法读取渲染清单，请稍后刷新。'}
}
nameInput.value=get('name')||'';nameInput.addEventListener('input',()=>put('name',nameInput.value));note.addEventListener('input',draft);check.addEventListener('change',draft);
groups.forEach(b=>b.onclick=()=>{draft();group=b.dataset.group;if(catalog)draw()});
byId('refresh').onclick=load;pick.onchange=()=>select(pick.selectedIndex);byId('prev').onclick=()=>select(pick.selectedIndex-1);byId('next').onclick=()=>select(pick.selectedIndex+1);
video.ontimeupdate=()=>{byId('clock').textContent=stamp(video.currentTime||0)};
byId('feedback').onsubmit=async e=>{
 e.preventDefault();if(inflight||!item||!api)return;
 const name=nameInput.value.trim(),suggestion=note.value.trim();if(!name||!suggestion){msg('请填写姓名和建议。');return}
 const key=draftKey(),payload={name,suggestion,task:item.id,media_sha256:item.sha256,time_s:check.checked?Math.round(video.currentTime*10)/10:null};
 let saved;try{saved=JSON.parse(get(key+':request')||'null')}catch{}
 if(saved&&saved.name===name&&saved.suggestion===suggestion&&saved.task===item.id&&saved.media_sha256===item.sha256&&((saved.time_s!==null)===check.checked))Object.assign(payload,saved);else payload.submission_id=crypto.randomUUID();
 put(key+':request',JSON.stringify(payload));draft();inflight=true;controls();msg('正在写入 NAS…');
 try{
  const r=await fetch(api+'/api/feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(18000)});
  const result=await r.json();if(!r.ok||result.id!==payload.submission_id||result.status!=='saved')throw Error(result.error||'未收到 NAS 保存回执');
  note.value='';check.checked=false;put(key,null);put(key+':request',null);const text='已保存到 NAS · '+new Date(result.saved_at).toLocaleTimeString('zh-CN',{hour12:false})+' · 回执 '+result.id.slice(0,8);put(key+':saved',text);msg(text)
 }catch(err){msg((err instanceof TypeError||err.name==='TimeoutError'?'连接失败，尚未确认写入 NAS':err.message)+'。草稿已保留，可重试。')}
 finally{inflight=false;controls()}
};
load();document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!inflight)load()});

setInterval(()=>{if(!document.hidden&&!inflight)load()},60000);
