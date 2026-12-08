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
let capacity = 0, request, loading = false;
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
function issueDetails(issues) {
  const details=node('details'), list=node('ul');
  details.append(node('summary','问题明细（'+issues.length+'）'),list);
  issues.forEach(i=>list.append(node('li',[i.person,i.id,i.body].filter(Boolean).join(' · ')+'\n'+i.note)));
  return details;
}
function roundPanel(p) {
  const panel=node('section'), wrap=node('div'), table=node('table');
  const done=p.workers.reduce((n,w)=>n+w.done,0), total=p.workers.reduce((n,w)=>n+w.total,0);
  panel.append(node('h2',p.title),node('p','第 '+p.start+'–'+(p.start+total-1)+' 条 · 已审核 '+done+' / '+total+' · 一切正常 '+(done-p.issues.length)+' 条 · 有问题 '+p.issues.length+' 条'));
  wrap.className='table-wrap';panel.append(wrap);wrap.append(table);
  const head=table.createTHead().insertRow();
  for(const s of ['审核人','已分配','已完成','待审核','一切正常','有问题','个人链接'])head.append(node('th',s));
  const body=table.createTBody();
  for (const w of p.workers) {
    const tr=body.insertRow();
    for (const v of [w.name,w.total,w.done,w.total-w.done,w.done-w.issues,w.issues])tr.insertCell().textContent=v;
    const url=new URL('./',location.href);url.hash='assignment='+w.token;
    const copy=node('button','复制链接');copy.type='button';
    copy.onclick=async()=>{try{await navigator.clipboard.writeText(url.href);copy.textContent='已复制'}catch{window.prompt('复制个人任务链接',url.href)}};
    tr.insertCell().append(copy);
  }
  if(p.issues.length)panel.append(issueDetails(p.issues));
  return panel;
}
async function refresh() {
  if (loading) return;
  loading=true;
  try {
    const data=await reviewAPI('report',key);
    const panels=data.rounds.map(roundPanel);
    const solo=node('section');
    solo.append(node('h2','独立审核'),node('p','已提交 '+data.solo.done+' 条审核记录 · 一切正常 '+(data.solo.done-data.solo.issues.length)+' 条 · 有问题 '+data.solo.issues.length+' 条'));
    if(data.solo.issues.length)solo.append(issueDetails(data.solo.issues));
    byId('reports').replaceChildren(...panels,solo);
    byId('updated').textContent='更新于 '+new Date().toLocaleTimeString('zh-CN')+'，每 30 秒刷新。';
  } finally {loading=false}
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
