'use strict';
(() => {
  const $=byId, panel=$('rubric-dashboard'), msg=$('rubric-status');
  const labels={modeling:'建模',grooming:'被毛',rigging:'绑定与动画'};
  const models={neon:'Neon',astra:'Astra'};
  const invoke=(op, data)=>reviewAPI('rubric_'+op,key,data);
  let busy=false, sequence=0, last='';
  const div=cls=>{const el=node('div'); el.className=cls; return el};
  function button(text,action,cls=''){
    const b=node('button',text);
    b.type='button'; b.className=cls; b.onclick=action;
    return b;
  }
  function status(text,error=false){
    msg.textContent=text;msg.classList.toggle('error',error);
  }
  function changeTab(active){
    $('animal-dashboard').hidden=active;panel.hidden=!active;
    $('rubric-tab').setAttribute('aria-pressed',String(active));
    $('animal-tab').setAttribute('aria-pressed',String(!active));
    history.replaceState(null,'',location.pathname+(active?'#rubric':''));
    if(active && !$('dashboard').hidden) load();
  }
  async function action(b,fn){
    if(busy)return;
    busy=b.disabled=true;
    try{await fn()}
    catch(e){status(e.message,true);msg.scrollIntoView({block:'nearest'})}
    finally{busy=b.disabled=false}
  }
  async function add(data){
    status('正在校验判据…');
    const d=await invoke('import',data);
    status('已导入 '+d.total+' 条，后台将逐条翻译。可以关闭页面，稍后回来查看进度。');
    await load(true);
    panel.scrollIntoView({block:'start'});
  }
  function sources(data){
    const out=[];
    for(const group of new Set(data.catalog.map(c=>c.group))){
      out.push(node('h3',group.replace('flow-','')));
      for(const c of data.catalog.filter(c=>c.group===group)){
        const line=div('r-source'),info=div('r-info'),actions=div('r-buttons');
        info.append(node('strong',c.title),node('small',c.task));
        for(const [axis,v] of Object.entries(c.axes)){
          const exists=data.packs.some(p=>p.group===group&&p.task===c.task&&p.rubric_sha256===v.sha);
          const b=button(labels[axis]+' '+v.count+(exists?' · 已导入':' · 导入'),()=>action(b,()=>add({group,task:c.task,axis,sha:v.sha})));
          b.title='专项'+v.version+' · '+v.sha;
          b.disabled=exists;actions.append(b);
        }
        if(!actions.childElementCount)actions.append(node('small','待回收初稿'));
        line.append(info,actions);out.push(line);
      }
    }
    $('r-sources').replaceChildren(...out);
  }
  function mediaControl(p,side,label){
    const wrap=div('r-side');
    const present=side==='reference'?p.reference:p.candidates[side]?.media;
    wrap.append(node('strong',label));
    if(present){
      const ready=node('small','已就绪 · '+present.slice(0,8));ready.title=present;wrap.append(ready);
    } else {
      const input=node('input');input.type='file';input.accept='.mp4,video/mp4';input.hidden=true;
      const b=button(side==='reference'?'添加参考视频':'待成品 · 添加视频',()=>input.click());
      input.onchange=()=>action(b,async()=>{
        const file=input.files[0];input.value='';
        if(!file)return;
        if(file.size>80*1024*1024)throw Error('视频不能超过 80 MB');
        if(!confirm('将「'+file.name+'」绑定为「'+p.title+'」的 '+label+'？已绑定的媒体将用于本版本的审核。'))return;
        status('正在上传 '+label+'…');
        const host=await reviewHost();
        const res=await fetch(host+'/api/animal-review/rubric/upload?pack='+p.id+'&side='+side,{
          method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'video/mp4'},
          credentials:'omit',referrerPolicy:'no-referrer',body:file,signal:AbortSignal.timeout(180000)
        });
        if(!res.ok)throw Error((await res.json().catch(()=>({}))).error||'上传失败');
        status('已绑定 '+label+'，请刷新已打开的审核页。');
        await load(true);
      });
      wrap.append(input,b);
    }
    return wrap;
  }
  function offlineButton(read){
    const b=button('下载离线 HTML',()=>action(b,async()=>{
      status('正在读取审核数据…');
      const label=b.textContent;
      try{
        await downloadRubric(await read(),text=>{status(text);b.textContent=text.startsWith('正在打包')?text:'正在准备…'});
      }finally{b.textContent=label}
    }));
    return b;
  }
  function packCard(p){
    const section=node('section'),h=div('r-head'),links=div('r-buttons');
    const preview=node('a','查看判据');preview.className='r-link';
    preview.href='rubric.html#pack='+p.id;
    const ready=p.translated===p.total;
    const assign=button('分发审核',()=>{form.hidden=!form.hidden;if(!form.hidden)names.focus()},'primary');
    const offline=offlineButton(()=>invoke('preview',{pack:p.id}));
    offline.disabled=assign.disabled=!ready;links.append(preview,offline,assign);h.append(node('h2',p.title),links);
    const state=node('p',p.task+' · '+p.version+' '+p.rubric_sha256.slice(0,10)+(p.pending?' · '+p.pending+' 个编写问题待确认':''));
    state.className='status';
    const progress=div('r-progress');
    const bar=node('progress');bar.max=p.total;bar.value=p.translated;
    const message=ready?'翻译完成':p.blocked?'翻译暂停':p.retrying?'翻译重试中':'翻译中';
    progress.append(bar,node('span',message+' '+p.translated+' / '+p.total+' · '+p.model.split('/').pop()));
    const media=div('r-media');
    for(const [side,label] of Object.entries({reference:'参考',...models}))media.append(mediaControl(p,side,label));
    const form=node('form');form.hidden=true;form.className='r-form';
    const names=node('textarea'),title=node('input'),l1=node('label','分发名称'),l2=node('label','审核人，每行一人');
    title.value=p.title;title.required=true;title.maxLength=140;names.rows=2;names.placeholder='留空时生成一个个人链接';
    const send=node('button','生成个人链接');send.className='primary';l1.append(title);l2.append(names);form.append(l1,l2,send);
    let request;
    form.oninput=()=>{request=null};
    form.onsubmit=e=>{
      e.preventDefault();action(send,async()=>{
        const people=names.value.split('\n').map(s=>s.trim()).filter(Boolean);
        request ||= crypto.randomUUID().replaceAll('-','');
        await invoke('create',{request_id:request,title:title.value,pack:p.id,names:people.length?people:['审核员 1']});
        status('已按判据均分。每人审核所分条目的两份成品。');
        await load(true);$('r-rounds').scrollIntoView({block:'start'});
      });
    };
    section.append(h,state,progress,media,form);return section;
  }
  function roundCard(r){
    const section=node('section'),head=div('r-head'),controls=div('r-buttons');
    const download=button('导出 verdict',()=>action(download,async()=>{
      const data=await invoke('export',{round:r.id});
      const link=node('a');link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
      link.download='verdict-'+r.id.slice(0,8)+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
    }));
    const records=div('r-records');
    const detail=button('查看明细',()=>action(detail,async()=>{
      if(records.childElementCount){records.replaceChildren();return}
      const data=await invoke('export',{round:r.id});
      records.append(node('p','仅显示已提交记录。撤回后，该成品的这一项重新待审。'));
      for(const [model,d] of Object.entries(data.products)){
        records.append(node('h3',models[model]+' · '+d.done+' / '+d.verdicts.length));
        for(const c of d.verdicts.filter(c=>c.answer)){
          const line=div('r-source'),body=div('r-info');
          body.append(node('strong',c.person+' · '+c.id+' · '+c.answer.choices.map(x=>x?'是':'否').join(' → ')+' · verdict '+c.verdict),
                      node('span',c.questions.map(q=>q.text||q.question).join(' / ')));
          if(c.answer.note)body.append(node('small',c.answer.note));
          const undo=button('撤回',()=>action(undo,async()=>{
            if(!confirm('撤回 '+models[model]+' 的 '+c.id+' 这条回答？'))return;
            await invoke('withdraw',{round:r.id,id:c.id,model,rev:c.answer.rev});
            await load(true);status('已撤回 '+models[model]+' · '+c.id);
          }),'withdraw');
          line.append(body,undo);records.append(line);
        }
      }
    }));
    const read=async()=>RubricCSV.fromRound(await invoke('export',{round:r.id}));
    const csv=button('导出 CSV',()=>action(csv,async()=>RubricCSV.save(await read())));
    const input=node('input');input.type='file';input.accept='.csv,text/csv';input.hidden=true;
    const upload=button('导入 CSV',()=>input.click());
    input.onchange=()=>{
      const file=input.files[0];input.value='';
      if(!file)return;
      action(upload,async()=>{
        const data=await read();
        const entries=await RubricCSV.readFile(file,data,true);
        if(!entries)return;
        const saved=await invoke('csv_import',RubricCSV.payload(data,entries));
        await load(true);
        status('已导入 '+saved.changed+' 条判断 · '+r.title);
        msg.scrollIntoView({block:'nearest'});
      });
    };
    controls.append(detail,download,csv,upload,input);head.append(node('h2',r.title),controls);section.append(head);
    const meta=node('p',new Date(r.created).toLocaleString('zh-CN')+' · '+r.id.slice(0,8)+' · '+r.workers.length+' 人');
    meta.className='status';section.append(meta);
    for(const w of r.workers){
      const line=div('r-source'),buttons=div('r-buttons');
      const link=node('a','进入审核');link.className='r-link';link.href='rubric.html#assignment='+w.token;link.target='_blank';link.rel='noopener';
      const copy=button('复制链接',async()=>{try{await navigator.clipboard.writeText(link.href);copy.textContent='已复制'}catch{prompt('个人链接',link.href)}});
      buttons.append(link,copy,offlineButton(()=>reviewAPI('rubric_open',w.token)));
      line.append(node('strong',w.name),node('span','Neon '+w.done.neon+' / '+w.total+'　Astra '+w.done.astra+' / '+w.total),buttons);
      section.append(line);
    }
    section.append(records);return section;
  }
  async function load(force=false){
    const seq=++sequence;
    try{
      const data=await invoke('report');
      if(seq!==sequence)return;
      const next=JSON.stringify(data);
      if(!force && (next===last || panel.querySelector('#r-packs form:not([hidden]),.r-records:not(:empty)')))return;
      last=next;sources(data);
      $('r-packs').replaceChildren(...data.packs.map(packCard));
      $('r-rounds').replaceChildren(...(data.rounds.length?data.rounds.map(roundCard):[node('p','还没有分发记录。')]));
      if(msg.classList.contains('error'))status('');
    }catch(e){status(e.message,true)}
  }
  $('r-import').onsubmit=e=>{
    e.preventDefault();const form=e.target;
    action(form.querySelector('button'),async()=>{
      const file=$('r-file').files[0];if(file.size>3*1024*1024)throw Error('文件不能超过 3 MB');
      await add({title:$('r-title').value.trim(),source:await file.text()});form.reset();
    });
  };
  $('animal-tab').onclick=()=>changeTab(false);
  $('rubric-tab').onclick=()=>changeTab(true);
  $('rubric-refresh').onclick=()=>load(true);
  new MutationObserver(()=>{if(!$('dashboard').hidden&&location.hash==='#rubric')changeTab(true)})
    .observe($('dashboard'),{attributes:true,attributeFilter:['hidden']});
  if(location.hash==='#rubric')changeTab(true);
  setInterval(()=>{if(!busy&&!document.hidden&&!panel.hidden&&!$('dashboard').hidden)load()},20000);
})();
