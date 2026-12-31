'use strict';
const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const labels = {body:'白模',seed:'毛发 Seed',other:'其他',product:'合成资产'};
const levels = {high:'高模',medium:'中模',low:'低模',unknown:'待测'};
const state = {type:'body',level:'high',family:'',limit:36,admit:false};
const controls = ['systems','review','status','search'];
const isPublic = document.body.dataset.public === 'true';
let data, observer;
function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}
const issuePrefix='fur-animal-scaling:body-issue:';
// Keep the published library and the reviewer's local changes separate.
const publishedExclusions=new Set();
function hasIssue(id) {
  try {
    const value=localStorage.getItem(issuePrefix+id);
    if (value!==null) return value==='1' || value.startsWith('open:');
  } catch {$('#storage-warning').hidden=false}
  return publishedExclusions.has(id);
}
function updateIssueButton(btn,marked) {
  btn.setAttribute('aria-pressed',String(marked));
  btn.title=marked?'取消标记':'标记有问题';
  btn.setAttribute('aria-label',btn.title+' · '+btn.dataset.name);
  btn.textContent=btn.classList.contains('detail-issue') ? btn.title : (marked?'有问题':'标记问题');
}
function syncIssue(id) {
  if (!data) return;
  for (const btn of all('.issue-button')) {
    if (!id || btn.dataset.id===id) updateIssueButton(btn,hasIssue(btn.dataset.id));
  }
  if (id) displayActions.refresh(id);
  render({keepLimit:true});
}
function issueButton(x,detail=false) {
  const btn=node('button','issue-button');
  btn.dataset.id=x.card_id;
  btn.dataset.name=x.name;
  if (detail) btn.classList.add('detail-issue');
  updateIssueButton(btn,hasIssue(x.card_id));
  btn.onclick=()=>{
    const key=issuePrefix+x.card_id;
    const marked=hasIssue(x.card_id);
    try {
      if (marked && publishedExclusions.has(x.card_id)) localStorage.setItem(key,'0');
      else if (marked) localStorage.removeItem(key);
      else localStorage.setItem(key,bodyComments.hasHistory(x.card_id)?'open:'+x.sha256:'1');
    } catch {
      if (detail) btn.parentElement.querySelector('span').textContent='无法保存，请允许浏览器存储';
      else toast('无法保存标记，请允许浏览器存储');
      return;
    }
    syncIssue(x.card_id);
    if (!detail) toast(marked?'已取消标记':displayActions.paused(x.card_id)?'已移入「未入库」，原件已保留':'已标记有问题，仅保存在此浏览器');
  };
  return btn;
}
window.addEventListener('storage',e=>{
  if (e.key===null) syncIssue();
  else if (e.key.startsWith(issuePrefix)) syncIssue(e.key.slice(issuePrefix.length));
});
// A page is one level and one family, regardless of search, filters or pagination.
const groupPrefix='fur-animal-scaling:group-done:';
const groupKey=(level,family)=>groupPrefix+level+':'+family;
const groups=new Map();
function indexGroups(entries) {
  for (const x of entries) {
    if (x.kind!=='body' || !x.family || !['high','medium','low'].includes(x.level)) continue;
    const key=groupKey(x.level,x.family);
    if (!groups.has(key)) groups.set(key,{level:x.level,family:x.family,total:0,done:false});
    groups.get(key).total++;
  }
  readGroups();
}
function readGroups() {
  for (const [key,group] of groups) {
    try {group.done=localStorage.getItem(key)==='1'}
    catch {group.done=false}
  }
}
function currentGroup() {
  return groups.get(groupKey(state.level,state.family));
}
function syncGroups() {
  readGroups();
  if (!data || state.type!=='body') return;
  if (['done','todo'].includes($('#review').value)) render({keepLimit:true});
  else updateProgress();
}
$('#group-done').onclick=()=>{
  const group=currentGroup();
  if (state.type!=='body' || !group) return;
  const key=groupKey(group.level,group.family);
  const done=!group.done;
  try {
    if (done) localStorage.setItem(key,'1');
    else localStorage.removeItem(key);
  } catch {
    toast('无法保存进度，请允许浏览器存储');
    return;
  }
  syncGroups();
  toast(levels[group.level]+' · '+familyName(group.family)+(done?' 整组已完成':' 已取消完成'));
};
window.addEventListener('storage',e=>{
  if (e.key===null || e.key.startsWith(groupPrefix)) syncGroups();
});
function mediaUrl(item, media) {
  if (isPublic) return media.publicUrl;
  return '/media/'+item.collection+'/'+encodeURIComponent(item.bundle)+'/'+media.path.split('/').map(encodeURIComponent).join('/')+'?v='+media.sha256;
}
function choose(item) {
  const values = Object.values(item.media);
  return {
    poster:item.media.clayMotion_poster || item.media.project_image || item.media.image || values.find(m=>/\.(png|webp)$/.test(m.path)),
    video:item.media.clayMotion || item.media.project_video || item.media.video || values.find(m=>m.path.endsWith('.mp4'))
  };
}
const query = () => $('#search').value.trim().toLowerCase();
const familyName = key => data.family_names[key] || key || '未分类';
const systemText = s => [s.id,s.emitter,s.name].join(' ').toLowerCase();
const format = n => n == null ? '待测' : n.toLocaleString('en-US')+' Tris';
function matches(x) {
  if (x.kind !== state.type) return false;
  if ($('#status').value && x.status !== $('#status').value) return false;
  if (x.kind === 'body') {
    const review=$('#review').value;
    if (review==='excluded') {
      if (!displayActions.paused(x.card_id)) return false;
    } else if (displayActions.paused(x.card_id)) return false;
    else if (review==='repaired') {
      if (!displayActions.isRepaired(x.card_id)) return false;
    } else if (review==='issue') {
      if (!hasIssue(x.card_id)) return false;
    } else if (review==='done' || review==='todo') {
      if (groups.get(groupKey(x.level,x.family))?.done!==(review==='done')) return false;
    } else if (review && x.needs_review !== (review==='review')) return false;
    if (state.admit && (!x.systemCount || !x.action)) return false;
  }
  if (x.kind === 'seed' && $('#systems').value && (x.systems.length===1) !== ($('#systems').value==='one')) return false;
  return !query() || x.searchText.includes(query());
}
function setFamily(key) {
  state.family=key;
  render();
}
function viewingRepairs() {
  return state.type==='body' && $('#review').value==='repaired';
}
function updateProgress() {
  const panel=$('#group-progress');
  panel.hidden=state.type!=='body' || viewingRepairs();
  if (viewingRepairs()) {
    for (const el of all('[data-level]')) {
      el.classList.remove('group-checked');
      el.removeAttribute('title');
    }
  }
  if (panel.hidden) return;
  const group=currentGroup(), btn=$('#group-done');
  const allGroups=[...groups.values()];
  const inLevel=allGroups.filter(g=>state.level==='all'||g.level===state.level);
  const inScope=inLevel.filter(g=>!state.family||g.family===state.family);
  const complete=items=>items.length>0 && items.every(g=>g.done);
  const ratio=items=>items.filter(g=>g.done).length+'/'+items.length;
  const scope=[levels[state.level],state.family && familyName(state.family)].filter(Boolean).join(' · ');
  $('#group-title').textContent=scope || '全部白模';
  $('#group-note').textContent=group ? '库内 '+(group.total-group.excluded)+' 份 · 未入库 '+group.excluded+' 份 · '+levels[state.level]+'已完成 '+ratio(inLevel)+' 组'
    : inScope.length ? '已完成 '+ratio(inScope)+' 组 · '+(state.level==='all'?'请选择具体档位':'请选择动物类别')
    : '该档位没有此类别的白模';
  btn.hidden=!group;
  btn.setAttribute('aria-pressed',String(!!group?.done));
  btn.setAttribute('aria-label',scope+(group?.done?' · 已完成，点击取消':' · 标记整组已完成'));
  btn.title=group?.done?'取消整组完成':'标记整个档位与类别，包括未加载及已过滤的白模';
  for (const el of all('[data-level]')) {
    const matches=allGroups.filter(g=>(!state.family||g.family===state.family) &&
      (el.dataset.level==='all'||g.level===el.dataset.level));
    el.classList.toggle('group-checked',complete(matches));
    el.title='已完成 '+ratio(matches)+' 组';
  }
  const buttons=all('#family-list button');
  for (const option of $('#mobile-family').options) {
    const matches=inLevel.filter(g=>!option.value||g.family===option.value);
    const button=buttons[option.index], done=complete(matches);
    button.classList.toggle('group-checked',done);
    button.title='已完成 '+ratio(matches)+' 组';
    option.textContent=(done?'✓ ':'')+option.dataset.label;
  }
}
function families(items) {
  $('#taxonomy').hidden = $('#mobile-family').hidden = state.type==='seed';
  if (state.type==='seed') {state.family='';return}
  const counts=new Map();
  for (const x of items) if (x.family) counts.set(x.family,(counts.get(x.family)||0)+1);
  // Keep a selected family visible even when this level has no matching assets.
  if (state.family && !counts.has(state.family)) counts.set(state.family,0);
  const select=$('#mobile-family'), buttons=$('#family-list');
  select.replaceChildren();
  buttons.replaceChildren();
  const keys=[...counts.keys()].sort((a,b)=>
    counts.get(b)-counts.get(a) || familyName(a).localeCompare(familyName(b),'zh')
  );
  for (const key of ['',...keys]) {
    const label=key?familyName(key):'全部类别', count=key?counts.get(key):items.length;
    const option=node('option','',label+' · '+count);
    option.value=key;
    option.dataset.label=option.textContent;
    select.append(option);
    const button=node('button','family'+(state.family===key?' active':''));
    button.append(node('span','',label),node('b','',count));
    button.onclick=()=>setFamily(key);
    buttons.append(button);
  }
  select.value=state.family;
}
function cardView(x) {
  const card=node('button','card'),visual=node('div','visual');
  card.setAttribute('aria-label','查看 '+x.name);
  const {poster,video}=choose(x);
  if (video && x.kind==='body') {
    const player=node('video');
    player.muted=player.defaultMuted=player.loop=player.playsInline=true;
    player.preload='none';
    player.dataset.src=mediaUrl(x,video);
    if (poster) player.poster=mediaUrl(x,poster);
    visual.append(player);
  } else if (poster) {
    const img=node('img');img.loading='lazy';img.alt=x.name;img.src=mediaUrl(x,poster);visual.append(img);
  } else visual.append(node('span','placeholder',x.status==='未渲染'?'未渲染':'暂无静帧'));
  if (video && x.kind!=='body') visual.append(node('span','play','▶'));
  const info=node('div','card-info'),meta=node('div','meta');
  let tag=labels[x.kind], note=x.status, sub=familyName(x.family)+' · '+x.bundle.slice(0,8);
  if (x.kind==='body') {
    tag=format(x.tris);
    note=x.needs_review && !viewingRepairs()?'待复核':levels[x.level];
    sub=familyName(x.family)+' · '+(x.action || '待补动作');
  } else if (x.kind==='seed') {
    tag=x.systems.length+' 个系统';
    sub='来源 · '+x.source_name;
  } else if (x.review_status) note=x.source_verifier_reward===0?'制作校验未通过':'待审阅';
  meta.append(node('span','kind',tag),node('span',x.needs_review && !viewingRepairs()?'flag':'',note));
  const caption=node('div','sub',sub);caption.title=sub;
  info.append(meta,node('h3','',x.name),caption);
  card.append(visual,info);
  card.onclick=()=>showDetail(x);
  if (x.kind!=='body') return card;
  const wrapper=node('div','body-card');
  const footer=node('div','body-footer');
  if (x.systemCount) meta.insertBefore(node('span','hair-count',x.systemCount+' 个系统'),meta.lastChild);
  footer.append(bodyComments.shortcut(x),issueButton(x));
  info.append(displayActions.badge(x));
  wrapper.append(card,footer);
  return wrapper;
}
function watchVideos() {
  observer?.disconnect();
  observer=new IntersectionObserver(entries=>{
    for(const {target:v,isIntersecting} of entries) {
      if (isIntersecting && !$('#detail').open && !document.hidden) {
        if (!v.src) v.src=v.dataset.src;
        v.play().catch(()=>{});
      } else v.pause();
    }
  },{threshold:0.12});
  all('.visual video').forEach(v=>observer.observe(v));
}
document.addEventListener('visibilitychange',watchVideos);
function render({more=false,keepLimit=false}={}) {
  if (!data) return;
  if (!more && !keepLimit) state.limit=36;
  const body=state.type==='body', seed=state.type==='seed';
  const repairedView=viewingRepairs();
  for (const el of all('.nav')) {
    const active=repairedView?el.id==='repaired':el.dataset.type===state.type;
    el.classList.toggle('active',active);
    if (active) el.setAttribute('aria-current','page');
    else el.removeAttribute('aria-current');
  }
  $('#revision').textContent='版本 '+(state.type==='product' && data.product_revision || data.revision);
  $('#section-title').textContent=repairedView?'已修复白模':labels[state.type];
  $('#kicker').textContent=repairedView?'REPAIRED ASSETS':seed?'SHARED FUR':state.type==='product'?'SYNTHETIC ASSETS':'STARTING ASSETS';
  $('#search').placeholder=seed?'搜索系统、发射面、来源或 ID':body?'搜索动物、展示动作或 ID':'搜索名称或 ID';
  const excludedView=body && $('#review').value==='excluded';
  $('#admit').hidden=$('#excluded').hidden=!body || repairedView;
  $('#export-feedback').hidden=!body;
  $('#export-excluded').hidden=!excludedView;
  $('#excluded').setAttribute('aria-pressed',String(excludedView));
  let available=0, excluded=0, repaired=0;
  for (const group of groups.values()) group.excluded=0;
  for (const x of data.entries) {
    if (x.kind!=='body') continue;
    if (displayActions.isRepaired(x.card_id)) repaired++;
    if (!displayActions.paused(x.card_id)) {available++;continue}
    excluded++;
    const group=groups.get(groupKey(x.level,x.family));
    if (group) group.excluded++;
  }
  $('.nav[data-type="body"] b').textContent=$('#stats .stat strong').textContent=available;
  $('#repaired b').textContent=repaired;
  $('#excluded').textContent='未入库（'+excluded+'）';
  displayActions.updateExport();
  if (!body || state.level!=='high' || $('#review').value!=='candidate') state.admit=false;
  $('#admit').setAttribute('aria-pressed',String(state.admit));
  for (const id of ['levels','review']) $('#'+id).hidden=!body;
  $('#systems').hidden=!seed;
  const items=data.entries.filter(matches);
  const inFamily=x=>!state.family || x.family===state.family;
  const byFamily=items.filter(inFamily);
  for (const el of all('[data-level]')) {
    el.setAttribute('aria-pressed',String(state.level===el.dataset.level));
    el.querySelector('b').textContent=byFamily.filter(x=>el.dataset.level==='all'||x.level===el.dataset.level).length;
  }
  const scoped=items.filter(x=>!body||state.level==='all'||x.level===state.level);
  families(scoped);
  const results=scoped.filter(inFamily);
  $('#context').hidden=!body&&!seed;
  $('#context').textContent=repairedView?'这里展示已发布修复版的白模。重新标记或添加新评论后，该白模会移出此页。':excludedView?'仅标记问题且没有评论的白模保留原件和预览，不计入资产库。取消标记或保存评论可在此浏览器恢复显示。正式库更新需导出审核记录并同步。':body?'入库流程　① 白模去重　② 关闭毛发，渲染一个动作　③ 判断毛发是否进入共享 Seed 库。入库候选仅显示同工程有毛发系统、已选动作且无需复核的高模。':'所有动物共用同一套毛发库。来源用于追溯，打开卡片可查看发射面和每个系统的 ID。';
  const total=results.length;
  const pending=results.filter(x=>x.needs_review).length;
  $('#result-count').textContent=(state.family?familyName(state.family)+' · ':'')+
    (seed?total+' 组 Seed · '+results.reduce((n,x)=>n+x.systems.length,0)+' 个系统':excludedView?total+' 份未入库':repairedView?total+' 份已修复':total+' 项资产')+
    (body&&!excludedView&&pending?' · '+pending+(repairedView?' 份保留原待复核标记':' 个待复核'):'');
  updateProgress();
  $('#empty').hidden=total>0;
  $('#more').hidden=total<=state.limit;
  const grid=$('#grid');
  if (!more) grid.replaceChildren();
  grid.append(...results.slice(grid.childElementCount,state.limit).map(cardView));
  watchVideos();
  const params=new URLSearchParams();
  if (!body) params.set('type',state.type);
  if (body && state.level!==(repairedView?'all':'high')) params.set('level',state.level);
  if (state.family) params.set('family',state.family);
  if (state.admit) params.set('admit','1');
  for (const id of controls) if ($('#'+id).value) params.set(id,$('#'+id).value);
  history.replaceState(null,'',location.pathname+(params.size?'?'+params:'')+location.hash);
}
function row(parent,label,content,copy) {
  const el=node('div','detail-row');
  el.append(node('label','',label),content instanceof Node?content:node('span','',String(content)));
  if (copy) {
    const btn=node('button','copy','复制');
    btn.onclick=async()=>{
      try {await navigator.clipboard.writeText(copy);toast('已复制')}
      catch {toast('请手动选择复制')}
    };
    el.append(btn);
  }
  parent.append(el);
}
function toast(message) {
  const t=$('#toast');t.textContent=message;t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'),2000);
}
let comments;
function showDetail(x,focusComment=false) {
  all('.visual video').forEach(v=>v.pause());
  const shell=node('div','detail-grid'),left=node('div','detail-media'),right=node('div','detail-body');
  shell.append(left,right);
  $('#detail-content').replaceChildren(shell);
  const {poster,video}=choose(x);
  if (video) {
    const el=node('video');
    el.controls=el.loop=el.muted=el.playsInline=true;
    if (poster) el.poster=mediaUrl(x,poster);
    el.src=mediaUrl(x,video);
    left.append(el);
    el.play().catch(()=>{});
  } else if (poster) {
    const el=node('img');el.src=mediaUrl(x,poster);el.alt=x.name;left.append(el);
  } else left.append(node('span','placeholder','未渲染'));
  const origin=x.kind==='seed'?'共享库':familyName(x.family);
  right.append(node('span','tag',origin+' / '+labels[x.kind]),node('h2','',x.name),node('p','',x.status));
  if (x.kind==='body') {
    const actions=node('div','issue-actions');
    actions.append(issueButton(x,true),node('span','','仅保存在此浏览器'));
    right.append(actions);
    displayActions.mount(right,x);
    comments=bodyComments.mount(right,x.card_id);
    if (x.body_revision) row(right,'修复批次',x.body_revision);
    if (x.body_revision && x.needs_review) row(right,'原审核状态','待复核');
    row(right,'网格',levels[x.level]+' · '+format(x.tris));
    row(right,'当前动作 ID',x.action||'待补动作',x.action);
    for (const alias of x.body_aliases||[]) row(right,'已合并的原卡片',node('code','',alias.card_id),alias.card_id);
    if (x.systemCount) {
      const link=node('a','',x.systemCount+' 个 · 查看来源工程 ↗');
      link.href='?type=seed&search='+encodeURIComponent(x.source_bundle||x.bundle);
      row(right,x.source_bundle?'来源工程登记的毛发系统':'同工程登记的毛发系统',link);
    } else row(right,'同工程登记的毛发系统','未登记');
    if (x.motion_finding) {
      row(right,'动作复核',x.motion_finding.label+' · '+x.motion_finding.summary);
      if (!isPublic && x.motion_finding.representative) {
        const link=node('a','','查看源审阅证据');
        link.href='http://127.0.0.1:18217/starter-catalog/bodies?id='+encodeURIComponent(x.motion_finding.representative);
        link.target='_blank';link.rel='noopener';
        row(right,'来源证据',link);
      }
    }
  }
  if (x.kind==='seed') {
    row(right,'原始来源',familyName(x.source_family)+' · '+x.source_name);
    row(right,'Seed ID',x.seed_key,x.seed_key);
    const systems=node('div');
    for (const s of x.systems) {
      const hit=query()&&systemText(s).includes(query());
      const entry=node('div','system'+(hit?' hit':''));
      entry.append(node('strong','',s.name),node('div','',s.emitter));
      row(entry,'系统 ID',node('code','',s.id),s.id);
      systems.append(entry);
    }
    row(right,'毛发系统 · '+x.systems.length,systems);
  }
  for (const [key,label] of [['obj','对象'],['rig','骨架'],['file','工程路径'],['sha256','工程 SHA-256'],['card_id','卡片 ID']]) {
    if (x[key]) row(right,label,node('code','',x[key]),x[key]);
  }
  if (x.sources?.length) row(right,'来源',x.sources.join('、'));
  if (x.review?.note) row(right,'审阅备注',x.review.note);
  if (x.preview_note && x.preview_note!==x.action) row(right,'预览记录',x.preview_note);
  if (x.review_status) row(right,'人工审阅',x.review_status);
  if (x.source_verifier_reward!=null) row(right,'制作校验',x.source_verifier_reward===1?'通过':'未通过');
  if (x.unresolved) row(right,'贴图记录',x.unresolved+' 条未解析引用');
  if (x.recipe) {
    const pre=node('pre','recipe',x.recipe.lazy?'正在读取配方…':JSON.stringify(x.recipe,null,2));
    row(right,'配方记录',pre);
    if (x.recipe.lazy) loadJson(isPublic?'data/recipes/'+encodeURIComponent(x.bundle)+'.json':'/api/recipes/products/'+encodeURIComponent(x.bundle))
      .then(r=>{pre.textContent=JSON.stringify(r,null,2)}).catch(()=>{pre.textContent='配方读取失败，请重试'});
  }
  $('#detail').showModal();
  $('#detail').scrollTop=0;
  if (focusComment) comments.input.focus();
}
function closeDetail() {
  if (!comments || comments.canClose()) $('#detail').close();
}
$('#detail .close').onclick=closeDetail;
$('#detail').onclick=e=>{if(e.target===$('#detail'))closeDetail()};
$('#detail').oncancel=e=>{e.preventDefault();closeDetail()};
$('#detail').onclose=()=>{
  displayActions.close();
  comments?.dispose();
  comments=null;
  $('#detail-content').replaceChildren();
  watchVideos();
};
function reset() {
  state.admit=false;
  state.family='';
  for(const id of controls) $('#'+id).value='';
}
all('.nav[data-type]').forEach(btn=>btn.onclick=()=>{state.type=btn.dataset.type;reset();render()});
all('[data-level]').forEach(btn=>btn.onclick=()=>{state.level=btn.dataset.level;render()});
function showRepairs() {
  reset();
  state.type='body';
  state.level='all';
  $('#review').value='repaired';
  render();
}
$('#repaired').onclick=showRepairs;
$('#admit').onclick=()=>{
  const show=!state.admit;
  reset();
  state.level='high';
  state.admit=show;
  if (show) $('#review').value='candidate';
  render();
};
$('#excluded').onclick=()=>{
  const show=$('#review').value!=='excluded';
  reset();
  state.level='all';
  if (show) $('#review').value='excluded';
  render();
};
$('#export-excluded').onclick=bodyComments.downloadExcluded;
$('#export-feedback').onclick=bodyComments.download;
$('#export-actions').onclick=displayActions.download;
$('#reset').onclick=()=>{
  if (viewingRepairs()) return showRepairs();
  reset();state.level='all';render();
};
$('#mobile-family').onchange=e=>setFamily(e.target.value);
for (const id of controls) $('#'+id).oninput=()=>render();
$('#more').onclick=()=>{state.limit+=36;render({more:true})};
async function loadJson(url) {
  const response=await fetch(url);
  if (!response.ok) throw Error(response.status);
  return response.json();
}
loadJson(isPublic?'data/assets.json?v=1231-resolved1':'/api/assets').then(async snapshot=>{
  // Include retained records for the review view and group history only.
  for (const x of snapshot.excludedBodies||[]) {
    if (x.kind!=='body') continue;
    publishedExclusions.add(x.card_id);
    snapshot.entries.push(x);
  }
  try {
    await bodyComments.resolveHistory(snapshot.resolvedFeedback,snapshot.entries);
  } catch {$('#storage-warning').hidden=false}
  try {await displayActions.prime(snapshot.entries)}
  catch {$('#storage-warning').hidden=false}
  data=snapshot;
  indexGroups(data.entries);
  displayActions.start();
  const params=new URLSearchParams(location.search);
  state.admit=params.get('admit')==='1';
  if (Object.keys(labels).includes(params.get('type'))) state.type=params.get('type');
  if (all('[data-level]').some(el=>el.dataset.level===params.get('level'))) state.level=params.get('level');
  const initialFamily=params.get('family');
  if (initialFamily && state.type!=='seed' && data.entries.some(x=>x.kind===state.type && x.family===initialFamily)) {
    state.family=initialFamily;
  }
  for (const id of controls) $('#'+id).value=params.get(id)||'';
  if (viewingRepairs() && !params.has('level')) state.level='all';
  const counts=new Map();
  for(const x of data.entries.filter(x=>x.kind==='seed')) counts.set(x.bundle,(counts.get(x.bundle)||0)+x.systems.length);
  for(const x of data.entries) {
    x.systemCount=counts.get(x.source_bundle||x.bundle)||0;
    x.searchText=[x.name,x.animal,x.card_id,x.bundle,x.source_bundle,x.body_revision,x.action,x.seed_key,x.source_animal,x.source_name,
      ...(x.body_aliases||[]).flatMap(a=>[a.card_id,a.name,a.obj,a.bundle]),
      familyName(x.source_family||x.family),...(x.systems||[]).map(systemText)].join(' ').toLowerCase();
  }
  const count=kind=>data.entries.filter(x=>x.kind===kind).length;
  for (const el of all('.nav[data-type]')) el.querySelector('b').textContent=count(el.dataset.type);
  for (const [n,label] of [[count('body'),'白模'],[count('seed'),'共享 Seed'],[[...counts.values()].reduce((a,b)=>a+b,0),'毛发系统']]) {
    const el=node('div','stat');el.append(node('strong','',n),node('span','',label));$('#stats').append(el);
  }
  render();
}).catch(error=>{$('#result-count').textContent='资产读取失败，请刷新重试';console.error(error)});
