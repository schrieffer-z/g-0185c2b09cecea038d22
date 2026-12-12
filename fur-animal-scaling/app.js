'use strict';
const $ = selector => document.querySelector(selector);
const state = {data: null, section:'seed_assets', family:'', type:'', status:'', search:'', part:1, reviewScope:'candidate', limit:48, source:''};
const labels = {body:'体型', coat:'花色', seed:'毛发供体', other:'其他', product:'合成资产'};
const roleLabels = {clayMotion:'白模动作', coatPreview:'花色预览', image:'工程预览', front:'正面', video:'工程动作', 'revision-file':'修订动作', 'revision-angle':'修订静帧', project_video:'工程动作', project_image:'工程预览'};
function node(tag, className, text) { const el=document.createElement(tag); if(className)el.className=className; if(text!==undefined)el.textContent=text; return el; }
function mediaUrl(item, media){ return item.web ? item.web.image : media.publicUrl; }
function choose(item){
  const media=item.media;
  const imageOrder=item.kind==='coat'?['coatPreview','image','front','clayMotion_poster','video_poster','project_image']:['revision-file_poster','clayMotion_poster','video_poster','image','front','coatPreview','project_image'];
  const videoOrder=item.kind==='body'?['revision-file','clayMotion','video','project_video']:['video','revision-file','clayMotion','project_video'];
  const poster=imageOrder.map(key=>media[key]).find(x=>x && (x.path.endsWith('.png')||x.path.endsWith('.webp'))) || Object.values(media).find(x=>(x.path.endsWith('.png')||x.path.endsWith('.webp')));
  const video=videoOrder.map(key=>media[key]).find(x=>x && x.path.endsWith('.mp4')) || Object.values(media).find(x=>x.path.endsWith('.mp4'));
  return {poster,video};
}
function belongsToPart(item){
  return state.data.partOneFamilies.has(item.family) === (state.part===1);
}
function passesReview(item){return state.type==='coat' ||  state.section!=='seed_assets' || (state.reviewScope==='all' || (state.reviewScope==='review' ? item.needs_review : !item.needs_review));}
function sourceOf(item) { return item.web?'web':'library'; }
function matchesSource(item) { return !state.source || sourceOf(item)===state.source; }
function filtered(){
 const items=state.data.entries.filter(item=>passesReview(item) && item.collection===state.section &&
   (state.section!=='seed_assets' || belongsToPart(item)) && (!state.family || item.family===state.family) &&
   (!state.type || item.kind===state.type) && (!state.status || item.status===state.status) &&
   (!state.search || [item.name,item.animal,item.card_id,item.bundle,state.data.family_names[item.family],
     item.web?'网图 网络图片':'',...(item.sources||[])].join(' ').toLocaleLowerCase().includes(state.search)));
 const coats=state.type==='coat';
 $('#coat-tools').hidden=!coats;
 $('#review-scope').hidden=state.section==='products'||coats;
 $('#status').hidden=coats;
 if(!coats)return items;
 const photos=items.filter(x=>x.web), library=items.filter(x=>!x.web);
 const counts={'':['全部花色',items.length],web:['网络图片',photos.length],library:['库内工程',library.length]};
 for(const button of document.querySelectorAll('#coat-tools button')){
   const key=button.dataset.source;
   button.setAttribute('aria-pressed',String(state.source===key));
   button.textContent=counts[key].join(' · ');
 }
 if(state.source)return items.filter(matchesSource);
 const rows=[];
 for(let i=0;i<Math.max(photos.length,library.length);i++){
   if(photos[i])rows.push(photos[i]);
   if(library[i])rows.push(library[i]);
 }
 return rows;
}
function stats(){
  const entries=state.data.entries, seeds=entries.filter(x=>x.collection==='seed_assets'), products=entries.filter(x=>x.collection==='products');
  $('#seed-count').textContent=seeds.length; $('#product-count').textContent=products.length;
  $('#revision').textContent='版本 '+state.data.revision;
  const box=$('#stats');box.replaceChildren();
  for(const [count,label] of [[new Set(seeds.filter(x=>!x.web).map(x=>x.bundle)).size,'起始工程'],[new Set(seeds.map(x=>x.family)).size,'动物类别'],[products.length,'合成资产']]){const stat=node('div','stat');stat.append(node('strong','',String(count)),node('span','',label));box.append(stat);}
}
function families(){
  const list=$('#family-list');list.replaceChildren();const counts=new Map();for(const item of state.data.entries.filter(x=>x.collection===state.section && (state.type!=='coat'||x.kind==='coat'&&matchesSource(x)) && passesReview(x) && (state.section!=='seed_assets' || belongsToPart(x)))){counts.set(item.family,(counts.get(item.family)||0)+1)}
  const ordered=new Map(Object.keys(state.data.family_names).filter(family=>counts.has(family)).map(family=>[family,counts.get(family)]));for(const [family,count] of counts){if(!ordered.has(family))ordered.set(family,count)}counts.clear();for(const pair of ordered)counts.set(...pair);
  const select=$('#mobile-family');select.replaceChildren();const option=node('option','','全部类别');option.value='';select.append(option);for(const [family] of counts){const opt=node('option','',state.data.family_names[family]||family||'未分类');opt.value=family;select.append(opt)}select.value=state.family;
  const all=node('button','family'+(!state.family?' active':''));all.append(node('span','','全部类别'),node('b','',String([...counts.values()].reduce((a,b)=>a+b,0))));all.onclick=()=>{state.family='';state.limit=48;render();};list.append(all);
  for(const [family,count] of counts){const button=node('button','family'+(state.family===family?' active':''));button.append(node('span','',state.data.family_names[family]||family||'未分类'),node('b','',String(count)));button.onclick=()=>{state.family=family;state.limit=48;render()};list.append(button)}
}
function cardView(item){
 const card=node('button','card');card.type='button';if(item.kind==='coat')card.dataset.source=sourceOf(item);card.setAttribute('aria-label','查看 '+item.name);const visual=node('div','visual');const {poster,video}=choose(item);
 if(item.kind==='body' && video){
  const player=node('video');player.muted=true;player.defaultMuted=true;player.loop=true;player.playsInline=true;player.setAttribute('playsinline','');player.preload='none';player.dataset.src=mediaUrl(item,video);if(poster)player.poster=mediaUrl(item,poster);visual.append(player);
 }else if(poster){const img=node('img');img.loading='lazy';img.decoding='async';img.alt=item.name;img.src=mediaUrl(item,poster);visual.append(img)}else visual.append(node('span','placeholder',item.status==='未渲染'?'未渲染':'暂无静帧'));
 if(video && item.kind!=='body')visual.append(node('span','play','▶'));const info=node('div','card-info'),meta=node('div','meta');meta.append(node('span','kind',item.web?'网络图片':item.kind==='coat'?'库内花色':labels[item.kind]||item.kind),node('span','',item.web?item.web.license:item.collection==='products' && item.review_status?(item.source_verifier_reward===0?'制作校验未通过':'待审阅')+' · '+item.status:item.needs_review?'待复核 · '+item.status:item.visual_pending?'待视觉复核 · '+item.status:item.status));info.append(meta,node('h3','',item.name),node('div','sub',(state.data.family_names[item.family]||item.family||'未分类')+' · '+(item.web?item.animal:item.bundle.slice(0,8))));card.append(visual,info);card.onclick=()=>showDetail(item);return card;
}
let observer;
function watchVideos(){
 if(observer)observer.disconnect();
 const videos=document.querySelectorAll('.visual video');
 observer=new IntersectionObserver(entries=>{for(const entry of entries){const video=entry.target;if(entry.isIntersecting && !$('#detail').open){if(!video.src)video.src=video.dataset.src;video.play().catch(()=>{});}else video.pause()}},{threshold:0.12});
 videos.forEach(video=>observer.observe(video));
}
function render(){
 if(!state.data)return;
 const params=new URLSearchParams(location.search);
 for(const key of ['type','source','part','family'])params.delete(key);
 if(state.type==='coat'){
   params.set('type','coat');
   if(state.part===2)params.set('part','2');
   if(state.source)params.set('source',state.source);
   if(state.family)params.set('family',state.family);
 }
 history.replaceState(null,'',location.pathname+(params.size?'?'+params:'')+location.hash);
 stats();families();document.querySelectorAll('.nav').forEach(n=>n.classList.toggle('active',n.dataset.section===state.section));
 $('#section-title').textContent=state.section==='seed_assets'?'起始资产':'合成资产';$('#kicker').textContent=state.section==='seed_assets'?'SEED ASSETS':'SYNTHETIC ASSETS';$('#types').hidden=state.section==='products';$('#parts').hidden=state.section==='products';$('#review-scope').hidden=state.section==='products';
 const seeds=state.data.entries.filter(x=>x.collection==='seed_assets');
 document.querySelectorAll('#parts button').forEach(button=>{const part=Number(button.dataset.part);button.classList.toggle('active',state.part===part);button.querySelector('b').textContent=seeds.filter(item=>state.data.partOneFamilies.has(item.family)===(part===1)).length});
 document.querySelectorAll('#types button').forEach(n=>n.classList.toggle('selected',n.dataset.type===state.type));
 const results=filtered();$('#result-count').textContent=(state.family?(state.data.family_names[state.family]||state.family)+' · ':'')+results.length+' 项资产'+(state.type==='coat'?(state.data.photoError?' · 网络图片读取失败，请刷新':' · '+results.filter(x=>x.web).length+' 张网图'):state.section==='seed_assets' && state.reviewScope==='candidate'?' · 已收起 '+state.data.entries.filter(item=>item.collection==='seed_assets' && belongsToPart(item) && item.needs_review).length+' 个待复核白模':'');$('#empty').hidden=results.length!==0;$('#grid').replaceChildren(...results.slice(0,state.limit).map(cardView));$('#more').hidden=results.length<=state.limit;watchVideos();
}
function row(parent,label,content,copy){const el=node('div','detail-row');el.append(node('label','',label));if(content instanceof Node)el.append(content);else el.append(node('span','',String(content)));if(copy){const b=node('button','copy','复制');b.onclick=async()=>{try{await navigator.clipboard.writeText(copy);toast('已复制')}catch{toast('请手动选择路径复制')}};el.append(b)}parent.append(el)}
function toast(message){const t=$('#toast');t.textContent=message;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2000)}
function showDetail(item){
 document.querySelectorAll('.visual video').forEach(video=>video.pause());
 const host=$('#detail-content');host.replaceChildren();const shell=node('div','detail-grid'),left=node('div','detail-media'),right=node('div','detail-body');let selected;
 const choices=Object.entries(item.media).filter(([role])=>!role.endsWith('_poster'));
 const chosen=choose(item);selected=choices.find(([,m])=>m===chosen.video)||choices.find(([,m])=>m===chosen.poster)||choices[0];
 function setMedia(pair){left.replaceChildren();document.querySelectorAll('.media-options button').forEach(b=>b.classList.toggle('active',b.dataset.role===pair?.[0]));if(!pair){left.append(node('span','placeholder','未渲染'));return}const [role,media]=pair;if(media.path.endsWith('.mp4')){const video=node('video');video.src=mediaUrl(item,media);video.controls=true;video.loop=true;video.muted=true;video.playsInline=true;video.preload='metadata';const poster=item.media[role+'_poster']||choose(item).poster;if(poster)video.poster=mediaUrl(item,poster);left.append(video);video.play().catch(()=>{});}else{const image=node('img');image.src=mediaUrl(item,media);image.alt=item.name;left.append(image)}}
 right.append(node('span','tag',(state.data.family_names[item.family]||item.family||'未分类')+' / '+(labels[item.kind]||item.kind)),node('h2','',item.name),node('p','',item.status));
 if(choices.length>1){const opts=node('div','media-options');for(const pair of choices){const b=node('button','',roleLabels[pair[0]]||pair[0]);b.dataset.role=pair[0];b.onclick=()=>setMedia(pair);opts.append(b)}right.append(opts)}
 if(item.web){
   const p=item.web;
   function link(url,text){const a=node('a','',text+' ↗');a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
   row(right,'花色来源','网络图片 · '+item.animal);
   row(right,'原始图片',link(p.url,p.title||p.name),p.url);
   row(right,'作者',p.author);
   row(right,'许可',p.license_url?link(p.license_url,p.license):p.license);
   row(right,'图片处理',p.conversion||'等比缩小并转为 PNG，保留完整构图');
   row(right,'图片文件',link(p.image,'查看大图'),new URL(p.image,location.href).href);
   if(p.used?.length)row(right,'关联配方',link('part1.html?q='+encodeURIComponent(p.id),p.used.length+' 份变体'));
   else row(right,'关联配方','图库备用');
   if(p.note)row(right,'参考范围',p.note);
   row(right,'图片 ID',item.card_id,item.card_id);
   if(item.sha256)row(right,'图片 SHA-256',node('code','',item.sha256),item.sha256);
 } else {
 row(right,'工程路径',node('code','',item.file),item.file);row(right,'工程 SHA-256',node('code','',item.sha256),item.sha256);row(right,'卡片 ID',node('code','',item.card_id),item.card_id);
 if(item.obj)row(right,'对象',item.obj);if(item.rig)row(right,'骨架',item.rig);if(item.actions?.length){const list=node('ul');for(const a of item.actions)list.append(node('li','',a));row(right,'动作 · '+item.actions.length,list)}
 if(item.layers?.length){const list=node('ul');for(const layer of item.layers)list.append(node('li','',Array.isArray(layer)?layer.join(' / '):String(layer)));row(right,'毛发系统 · '+item.layers.length,list)}
 if(item.motion_finding){row(right,'动作复核',item.motion_finding.label+'：'+item.motion_finding.summary);}if(item.sources?.length)row(right,'来源',item.sources.join('、'));if(item.review?.note)row(right,'审阅备注',item.review.note);if(item.preview_note)row(right,'预览记录',item.preview_note);if(item.review_status)row(right,'人工审阅',item.review_status);if(item.source_verifier_reward!==null && item.source_verifier_reward!==undefined)row(right,'制作校验',item.source_verifier_reward===1?'通过':'未通过');if(item.unresolved)row(right,'贴图记录',item.unresolved+' 条未解析引用');if(item.recipe){if(item.recipe.kind==='historical-copy')row(right,'配方状态','原始合成配方未提供；已保存可校验的历史成品复制记录');const pre=node('pre','recipe',item.recipe.lazy?'正在读取配方…':JSON.stringify(item.recipe,null,2));row(right,'配方记录',pre);if(item.recipe.lazy)fetch('data/recipes/'+encodeURIComponent(item.bundle)+'.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(recipe=>{pre.textContent=JSON.stringify(recipe,null,2)}).catch(()=>{pre.textContent='配方读取失败，请重试'})}
 }
 shell.append(left,right);host.append(shell);$('#detail').showModal();setMedia(selected);
}
$('#detail .close').onclick=()=>$('#detail').close();$('#detail').addEventListener('click',e=>{if(e.target===$('#detail'))$('#detail').close()});$('#detail').addEventListener('close',()=>{$('#detail-content').replaceChildren();watchVideos()});
document.querySelectorAll('#parts button').forEach(b=>b.onclick=()=>{state.part=Number(b.dataset.part);state.family='';state.limit=48;render()});document.querySelectorAll('.nav').forEach(b=>b.onclick=()=>{state.section=b.dataset.section;state.family='';state.type='';state.limit=48;render()});document.querySelectorAll('#types button').forEach(b=>b.onclick=()=>{state.type=b.dataset.type;state.source="";if(state.type==="coat"){state.status="";$("#status").value=""}else if(state.reviewScope==="review"){state.reviewScope="candidate";$("#review-scope").value="candidate"}state.limit=48;render()});$('#search').oninput=e=>{state.search=e.target.value.trim().toLocaleLowerCase();state.limit=48;render()};$('#mobile-family').onchange=e=>{state.family=e.target.value;state.limit=48;render()};$('#review-scope').onchange=e=>{state.reviewScope=e.target.value;state.family='';if(state.reviewScope==='review')state.type='body';state.limit=48;render()};$('#status').onchange=e=>{state.status=e.target.value;state.limit=48;render()};$('#more').onclick=()=>{state.limit+=48;render()};
const initial=new URLSearchParams(location.search);
if(initial.get('type')==='coat'){
 state.type='coat';
 state.source=['web','library'].includes(initial.get('source'))?initial.get('source'):'';
 state.part=initial.get('part')==='2'?2:1;
 state.family=initial.get('family')||'';
}
document.querySelectorAll('#coat-tools button').forEach(b=>b.onclick=()=>{state.source=b.dataset.source;state.limit=48;render()});
async function loadJson(url){
 const r=await fetch(url);
 if(!r.ok)throw Error(String(r.status));
 return r.json();
}
Promise.all([loadJson('data/assets.json'),loadJson('data/coat-references.json').catch(()=>null)]).then(([data,photos])=>{
 data.photoError=photos===null;
 // Cycle through families so the initial group of photos covers the catalog.
 const byFamily=new Map();
 for(const p of photos||[]){
   if(!byFamily.has(p.family))byFamily.set(p.family,[]);
   byFamily.get(p.family).push(p);
 }
 const gallery=[];
 for(let i=0;i<Math.max(0,...[...byFamily.values()].map(a=>a.length));i++){
   for(const key of Object.keys(data.family_names)){
     const p=byFamily.get(key)?.[i];
     if(p)gallery.push(p);
   }
 }
 for(const p of gallery)data.entries.push({
  collection:'seed_assets',bundle:p.id,card_id:p.id,kind:'coat',family:p.family,
  animal:p.species,name:p.name,sha256:p.sha256,web:p,status:'网络参考图',
  media:{coatPreview:{path:p.id+'.png',sha256:p.sha256}},sources:[p.author,p.license]
 });
 const groups=new Map();for(const item of data.entries){if(item.collection==='seed_assets' && item.kind==='seed' && item.seed_key){if(!groups.has(item.family))groups.set(item.family,new Set());groups.get(item.family).add(item.seed_key)}}data.partOneFamilies=new Set([...groups].filter(([,keys])=>keys.size>=2).map(([family])=>family));state.data=data;render()}).catch(error=>{$('#result-count').textContent='资产读取失败，请刷新重试';console.error(error)});
