'use strict';

// A choice records a request. Only the published video controls the displayed action.
const displayActions=(()=>{
  const prefix='fur-animal-scaling:display-action:';
  const counts=new Map();
  const publishedRepairs=new Set();
  function isRepaired(id){
    return publishedRepairs.has(id) && !hasIssue(id) && !counts.get(id);
  }
  let catalog,loading,current;
  const key=x=>prefix+x.card_id+':'+x.sha256;
  function load(){
    if (!loading) loading=loadJson('data/actions.json?v=bba02255c332')
      .then(result=>catalog=result).catch(error=>{loading=null;throw error});
    return loading;
  }
  function chosen(x){
    try {return localStorage.getItem(key(x))||''}
    catch {return ''}
  }
  function paused(id){
    return hasIssue(id) && (counts.has(id) ? counts.get(id)===0 : publishedExclusions.has(id));
  }
  function choice(x){
    const name=chosen(x);
    if (!name || name===x.action || paused(x.card_id) || !counts.has(x.card_id)) return;
    const record=catalog?.[x.card_id];
    if (record?.sha256===x.sha256) return record.options.find(a=>a.name===name);
  }
  function paintCard(x,el){
    el.classList.toggle('paused',paused(x.card_id));
    const pending=choice(x);
    el.textContent=paused(x.card_id)?'未入库 · 无评论':pending?'待替换 · '+pending.name:'';
    el.title=el.textContent;
    el.hidden=!el.textContent;
  }
  function badge(x){
    const el=node('div','action-status');
    el.dataset.id=x.card_id;
    paintCard(x,el);
    return el;
  }
  function refresh(id){
    if (!data) return;
    const x=data.entries.find(v=>v.kind==='body' && v.card_id===id);
    if (!x) return;
    for (const el of all('.action-status')) if (el.dataset.id===id) paintCard(x,el);
    if (current?.id===id) current.update();
    if (chosen(x) || !$('#export-actions').hidden) updateExport();
  }
  function countChanged(id,n){
    if (counts.get(id)===n) return;
    const wasExcluded=paused(id), wasRepaired=isRepaired(id);
    counts.set(id,n);
    refresh(id);
    if (data && (wasExcluded!==paused(id) || wasRepaired!==isRepaired(id))) render({keepLimit:true});
  }
  function mount(parent,x){
    const panel=node('section','action-picker');
    const heading=node('div','action-heading');
    const label=node('label','','选择展示动作');
    label.htmlFor='display-action';
    const reset=node('button','','撤销选择');
    heading.append(label,reset);
    const playing=node('div','playing','当前播放 · '+(x.action||'无'));
    const select=node('select');
    select.id=label.htmlFor;
    const hint=node('div','action-hint');
    hint.setAttribute('role','status');
    const rule=node('div','action-rule','可选循环行走、循环奔跑，或原速超过 1 秒的动作。');
    panel.append(playing,heading,select,rule,hint);
    parent.append(panel);
    let ready=false,failed=false;
    function update(){
      const id=x.card_id, pending=choice(x);
      const hold=paused(id);
      const empty=select.options.length<=1;
      select.hidden=!ready || hold || empty;
      select.disabled=!counts.has(id);
      rule.hidden=hold;
      reset.hidden=!pending;
      select.value=pending?.name||'';
      hint.classList.toggle('on-hold',hold);
      hint.textContent=hold?'未入库，原件已保留。取消标记或保存评论可在此浏览器恢复显示。':
        failed?'动作清单读取失败，请重新打开详情。':
        !ready?'正在读取动作…':
        !counts.has(id)?'正在核对评论状态…':
        empty?'此白模没有其他符合条件的动作。':
        pending?'待替换 · '+pending.name+'。仅保存在此浏览器，重新渲染后才会更新视频。':'每个白模只能选一个，选择后自动保存到此浏览器。';
    }
    current={id:x.card_id,update};
    update();
    load().then(index=>{
      if (!panel.isConnected) return;
      const record=index[x.card_id];
      if (!record || record.sha256!==x.sha256) throw Error('Asset version mismatch');
      const blank=node('option','','保留当前预览');
      blank.value='';
      select.append(blank);
      for (const [group,title] of [['walk','循环行走'],['run','循环奔跑'],['long','原速超过 1 秒']]){
        const optgroup=node('optgroup');
        optgroup.label=title;
        for (const a of record.options) {
          if (a.group!==group || a.name===x.action) continue;
          const duration=a.seconds>1 && a.seconds<1.005 ? a.seconds : Number(a.seconds.toFixed(2));
          const opt=node('option','',a.name+' · '+duration+' 秒');
          opt.value=a.name;
          optgroup.append(opt);
        }
        if (optgroup.children.length) select.append(optgroup);
      }
      ready=true;
      update();
    }).catch(()=>{failed=true;update()});
    function change(name){
      if (!ready || paused(x.card_id) || !counts.has(x.card_id)) return;
      try {
        if (name) localStorage.setItem(key(x),name);
        else localStorage.removeItem(key(x));
      } catch {
        update();
        hint.textContent='保存失败，请允许浏览器存储后重试。';
        return;
      }
      refresh(x.card_id);
    }
    select.onchange=()=>change(select.value);
    reset.onclick=()=>change('');
  }
  function selected(){
    return data.entries.filter(x=>x.kind==='body' && choice(x));
  }
  function updateExport(){
    const button=$('#export-actions');
    const n=state.type==='body' && catalog?selected().length:0;
    button.hidden=!n;
    button.textContent='导出动作选择（'+n+'）';
  }
  async function start(){
    const bodies=data.entries.filter(x=>x.kind==='body');
    try{
      await load();
      await Promise.all(bodies.filter(x=>chosen(x)).map(async x=>{
        countChanged(x.card_id,await bodyComments.count(x.card_id));
        refresh(x.card_id);
      }));
      updateExport();
    }catch { /* The detail panel reports unavailable data and retries on reopen. */ }
  }
  async function download(){
    try{
      const rows=[];
      for (const x of selected()){
        countChanged(x.card_id,await bodyComments.count(x.card_id));
        const a=choice(x);
        if (a) rows.push({card_id:x.card_id,sha256:x.sha256,animal:x.name,current:x.action,action:a.name,
          first:a.first,last:a.last,fps:catalog[x.card_id].fps,slot:a.slot,group:a.group});
      }
      if (!rows.length) return toast('暂无待替换动作');
      const link=node('a');
      link.download='白模展示动作.json';
      link.href=URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}));
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    }catch {toast('无法核对评论状态，未导出')}
  }
  window.addEventListener('storage',e=>{
    if (!data) return;
    if (e.key===null || e.key.startsWith(prefix)){
      if (!e.key) {
        current?.update();
        updateExport();
        return;
      }
      const x=data.entries.find(item=>item.kind==='body' && key(item)===e.key);
      if (x) bodyComments.count(x.card_id).then(n=>{
        countChanged(x.card_id,n);
        refresh(x.card_id);
      }).catch(()=>{$('#storage-warning').hidden=false});
    }
  });
  async function prime(entries){
    for (const x of entries) {
      if (x.kind==='body' && x.body_revision) publishedRepairs.add(x.card_id);
    }
    const totals=await bodyComments.totals();
    for (const x of entries) if (x.kind==='body') counts.set(x.card_id,totals.get(x.card_id)||0);
  }
  return {chosen,paused,isRepaired,prime,mount,badge,start,refresh,countChanged,updateExport,download,close(){current=null}};
})();
