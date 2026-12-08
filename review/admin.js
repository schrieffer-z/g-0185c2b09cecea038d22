'use strict';
const byId = id => document.getElementById(id);
function node(tag, text) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  return el;
}
function notice(text, error=false) {
  byId('notice').textContent = text;
  byId('notice').classList.toggle('error',error);
}
const keyFromLink = new URLSearchParams(location.hash.slice(1)).get('key');
let key = keyFromLink || sessionStorage.getItem('review-admin') || '';
if (keyFromLink) history.replaceState(null,'',location.pathname);
let capacity = 0, request, refreshSequence = 0;
function instructions() {
  const count = byId('count').valueAsNumber, people = byId('people').valueAsNumber;
  const start = byId('start').valueAsNumber;
  const names = byId('names').value.split('\n').map(s => s.trim()).filter(Boolean);
  const valid = [people,count,start].every(Number.isInteger) && people>=1 && people<=200 && count>=people && start>=1 && start+count-1<=capacity && (!names.length || (names.length===people && new Set(names).size===people));
  const n = Math.floor(count / people), extra = count % people;
  const distribution = extra ? extra+' 人各 '+(n+1)+' 条，其余 '+(people-extra)+' 人各 '+n+' 条' : '每人 '+n+' 条';
  byId('split').textContent = '当前可审核 '+capacity+' 条。'+(valid ? '本次 '+distribution+'。' : '请核对任务范围、人数和姓名。');
  byId('generate').disabled = !valid;
  return {title:byId('title').value.trim(), start,count,names:names.length?names:Array.from({length:valid?people:0},(_,i)=>'审核员 '+(i+1))};
}
async function withdraw(record, button) {
  const label = record.person+' · '+record.id;
  const note = record.note.trim() || '这条资产没问题';
  if (!window.confirm('撤回 '+label+' 的审核？\n\n'+note+'\n\n确认后，该资产将回到待审核。')) return;
  const status = byId('review-action');
  button.disabled = true;
  try {
    const {store, slot, key: assetKey, rev} = record;
    await reviewAPI('withdraw', key, {store, slot, key: assetKey, rev});
  } catch (error) {
    status.textContent = error.message;
    button.disabled = false;
    return;
  }
  status.textContent = '已撤回 '+label+' 的审核。';
  try { await refresh(); }
  catch { status.textContent += ' 请点“刷新统计”重新加载列表。'; }
}
function reviewDetails(records, title, id) {
  const details=node('details'), list=node('ul');
  details.dataset.detail=id;
  details.append(node('summary',title+'（'+records.length+'）'),list);
  list.className='review-records';
  for (const record of records) {
    const li=node('li'), text=node('div'), button=node('button','撤回审核');
    text.append(node('strong',[record.person,record.id,record.body].filter(Boolean).join(' · ')));
    if (record.note.trim()) text.append(node('p',record.note.trim()));
    button.type='button';button.className='withdraw';
    button.setAttribute('aria-label','撤回审核 · '+record.person+' · '+record.id);
    button.onclick=()=>withdraw(record,button);
    li.append(text,button);list.append(li);
  }
  return details;
}
function addReviewDetails(panel, group, id) {
  if (group.issues.length) panel.append(reviewDetails(group.issues,'问题明细',id+'/issues'));
  if (group.normal?.length) panel.append(reviewDetails(group.normal,'一切正常明细',id+'/normal'));
}
async function deleteRound(round, description, done, button) {
  if (!window.confirm('删除「'+round.title+'」这轮分发？\n'+description+'\n\n本轮的个人链接将停用，'+done+' 条已提交审核将随本轮归档。')) return;
  const status = byId('review-action');
  button.disabled = true;
  try {
    await reviewAPI('delete_round',key,{id:round.id,version:round.version});
  } catch (error) {
    status.textContent = error.message;
    button.disabled = false;
    return;
  }
  if (request === round.id) request = null;
  status.textContent = '已删除「'+round.title+'」分发（'+description+'）。';
  try { await refresh(); }
  catch { status.textContent += ' 请点“刷新统计”重新加载列表。'; }
}
function roundPanel(p) {
  const panel=node('section'), wrap=node('div'), table=node('table');
  const done=p.workers.reduce((n,w)=>n+w.done,0), total=p.workers.reduce((n,w)=>n+w.total,0);
  const size=total+' 条 · '+p.workers.length+' 人';
  const created=new Date(p.created).toLocaleString('zh-CN',{year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
  const header=node('div'), remove=node('button','删除本轮分发');
  header.className='round-heading';remove.type='button';remove.className='withdraw';
  remove.onclick=()=>deleteRound(p,created+' · '+size,done,remove);
  header.append(node('h2',p.title+' · '+size),remove);
  panel.append(header,node('p','创建于 '+created+' · 分发时第 '+p.start+'–'+(p.start+total-1)+' 条'));
  panel.append(node('p','已审核 '+done+' / '+total+' · 一切正常 '+(done-p.issues.length)+' 条 · 有问题 '+p.issues.length+' 条'));
  if(p.shared_assets)panel.append(node('p','其中 '+p.shared_assets+' 条资产也在其他分发中。'));
  wrap.className='table-wrap';panel.append(wrap);wrap.append(table);
  const head=table.createTHead().insertRow();
  for(const s of ['审核人','分配范围','已分配','已完成','待审核','一切正常','有问题','个人链接'])head.append(node('th',s));
  const body=table.createTBody();
  let first=p.start;
  for (const w of p.workers) {
    const tr=body.insertRow();
    for (const v of [w.name,first+'–'+(first+w.total-1),w.total,w.done,w.total-w.done,w.done-w.issues,w.issues])tr.insertCell().textContent=v;
    first+=w.total;
    const url=new URL('./',location.href);url.hash='assignment='+w.token;
    const copy=node('button','复制链接');copy.type='button';
    copy.onclick=async()=>{try{await navigator.clipboard.writeText(url.href);copy.textContent='已复制'}catch{window.prompt('复制个人任务链接',url.href)}};
    tr.insertCell().append(copy);
  }
  addReviewDetails(panel,p,p.id);
  return panel;
}
async function refresh() {
    const sequence=++refreshSequence;
    const data=await reviewAPI('report',key);
    if (sequence!==refreshSequence) return;
    const expanded=new Set(Array.from(byId('reports').querySelectorAll('details[open]'),d=>d.dataset.detail));
    const panels=data.rounds.map(roundPanel);
    byId('allocation-summary').textContent=data.rounds.length
      ? data.rounds.length+' 轮分发，共涉及 '+data.unique_assets+' 条不同资产。'+(data.shared_assets?'其中 '+data.shared_assets+' 条出现在多轮分发中。':'')
      : '暂无分发。';
    const solo=node('section');
    solo.append(node('h2','独立审核'),node('p','已提交 '+data.solo.done+' 条审核记录 · 一切正常 '+(data.solo.done-data.solo.issues.length)+' 条 · 有问题 '+data.solo.issues.length+' 条'));
    addReviewDetails(solo,data.solo,'solo');
    byId('reports').replaceChildren(...panels,solo);
    for (const d of byId('reports').querySelectorAll('details')) d.open=expanded.has(d.dataset.detail);
    byId('updated').textContent='更新于 '+new Date().toLocaleTimeString('zh-CN')+'，每 30 秒刷新。';
}
async function login() {
  try {
    await refresh();
    sessionStorage.setItem('review-admin',key);
    byId('login').hidden=true;byId('dashboard').hidden=false;byId('key').value='';
    const d=await reviewAPI('capacity',key);capacity=d.total;
    byId('count').value=Math.min(100,capacity);byId('people').value=Math.min(5,capacity);
    instructions();notice('');
  } catch(e){notice(e.message,true)}
}
byId('login').onsubmit=e=>{e.preventDefault();key=byId('key').value.trim();login()};
byId('create').oninput=()=>{request=null;instructions()};
byId('create').onsubmit=async e=>{
  e.preventDefault();
  const data=instructions();
  request ||= crypto.randomUUID().replaceAll('-','');
  byId('generate').disabled=true;
  try {
    await reviewAPI('create',key,{...data,request_id:request});
    await refresh();
    notice('分发已创建，请从下方复制每位审核人的个人链接。');
    byId('reports').scrollIntoView({block:'start'});
  } catch(e){notice(e.message,true)}
  finally {instructions()}
};
function refreshReport(){refresh().catch(e=>notice(e.message,true))}
byId('refresh').onclick=refreshReport;
setInterval(()=>{if(!document.hidden && !byId('dashboard').hidden)refreshReport()},30000);
if(key)login();
