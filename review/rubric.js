'use strict';
(async()=>{
  const $=id=>document.getElementById(id);
  const el=(tag,text,cls='')=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const button=(text,fn,cls='')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b};
  const params=new URLSearchParams(location.hash.slice(1));
  const pack=params.get('pack'), preview=!!pack, models=['neon','astra'], titles={neon:'Neon',astra:'Astra'};
  const token=preview?sessionStorage.getItem('review-admin'):params.get('assignment');
  $('back').hidden=!preview;
  if(!token)throw Error(preview?'请先登录管理页，再打开题库。':'请使用完整的个人审核链接。');
  const data=await reviewAPI(preview?'rubric_preview':'rubric_open',token,preview?{pack}:{});
  const host=await reviewHost();
  const {rows,candidates,revisions}=data;
  const answers=Object.assign(Object.create(null),data.answers);
  const complete=(row,m)=>!!answers[row.id]?.[m];
  const available=models.filter(m=>candidates[m]);
  const pending=row=>available.some(m=>!complete(row,m));
  let index=Math.max(0,rows.findIndex(pending));
  const drafts=new Map(), saving=new Set();
  const currentDraft=(row,m)=>{
    const key=m+':'+row.id;
    if(!drafts.has(key)){
      const old=answers[row.id]?.[m];
      drafts.set(key,{choices:old?.choices.slice()||[],note:old?.note||'',error:''});
    }
    return drafts.get(key);
  };
  $('title').textContent=data.title;
  $('meta').textContent=[preview?'题库预览 · 只读':data.name,data.task,data.version,
    data.pending?data.pending+' 个编写问题待确认':null].filter(Boolean).join(' · ');
  $('provenance').textContent='独立翻译模型 '+data.model+'　·　Rubric SHA-256 '+data.rubric_sha256;
  function media(screen,path,label){
    if(!path){
      screen.replaceChildren(el('span',label==='参考'?'待参考素材':'待成品'));return;
    }
    const isVideo=path.endsWith('.mp4'), item=el(isVideo?'video':'img');
    if(isVideo){
      item.controls=true;item.playsInline=true;item.muted=item.defaultMuted=true;item.loop=true;
      item.autoplay=!matchMedia('(prefers-reduced-motion: reduce)').matches;
    }else{
      item.alt=label;item.tabIndex=0;item.setAttribute('role','button');
      item.onclick=()=>{$('zoom').querySelector('img').src=item.src;$('zoom').showModal()};
      item.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();item.click()}};
    }
    item.setAttribute('aria-label',label);
    item.onerror=()=>{if(screen.contains(item))screen.replaceChildren(button('加载失败，重试',()=>media(screen,path,label)))};
    screen.replaceChildren(item);item.src=host+path;
  }
  for(const m of models){
    const c=candidates[m],box=$(m);
    const label=box.querySelector('small');
    label.textContent=c?(c.candidate_sha256?'成品 ':'视频 ')+(c.candidate_sha256||c.media).slice(0,8):'待就绪';
    label.title=c?.candidate_sha256||c?.media||'';
    media(box.querySelector('.r-screen'),c?.url,titles[m]);
  }
  function reference(row){
    const tracks=row.evidence.map((e,i)=>[e.url,'特写 '+(i+1),e.label]);
    if(data.reference)tracks.push([data.reference,'全身动作','题目参考视频']);
    const buttons=tracks.map(([url,text,label],i)=>{
      const b=button(text,()=>{
        buttons.forEach((btn,k)=>btn.setAttribute('aria-pressed',String(k===i)));
        media($('ref-media'),url,'参考 · '+label);
      });
      b.title=label;return b;
    });
    $('films').replaceChildren(...buttons);
    if(buttons.length)buttons[0].click();else media($('ref-media'),null,'参考');
    $('reference-detail').replaceChildren();
    if(row.reference)$('reference-detail').append(el('p',row.reference));
    if(row.refs.length>row.evidence.length)$('reference-detail').append(el('small','部分专项特写未随文件导入。'));
  }
  function donePath(row,d){
    return d.choices.length && (d.choices[0]||d.choices.length===row.targets.length);
  }
  function valueOf(row,choices){
    if(row.kind==='defect')return choices[0];
    if(row.kind==='data')return !choices[0];
    return choices[0]?1:choices[1]?0.5:0;
  }
  function label(row,value){
    return (row.kind==='levels'?'value':'defect')+' = '+value;
  }
  function drawAnswer(m){
    const row=rows[index],container=$(m).querySelector('.r-decision');
    const d=currentDraft(row,m),old=answers[row.id]?.[m],c=candidates[m];
    const lock=!c || preview || !row.questions || saving.has(m);
    const path=el('div',undefined,'answer-path');
    container.replaceChildren(path);
    for(const [i,q] of (row.questions||[{question:'待翻译'}]).entries()){
      if(i && d.choices[i-1]!==false && !preview)break;
      if(i)path.append(el('p',[q.question,q.text].filter(Boolean).join(' ')));
      const buttons=el('div',undefined,'choices');
      for(const yes of [true,false]){
        const b=button(yes?'是':'否',()=>{
          if(d.choices[i]!==yes)d.choices.splice(i,d.choices.length,yes);
          d.error='';drawAnswer(m);
        });
        b.disabled=lock;b.setAttribute('aria-pressed',String(d.choices[i]===yes));
        b.setAttribute('aria-label',titles[m]+' · 第 '+(i+1)+' 问 · '+b.textContent);
        buttons.append(b);
      }
      path.append(buttons);
    }
    const status=el('p','','r-answer-status');
    container.append(status);
    if(!c||preview||!row.questions){
      status.textContent=!c?'成品到达后可作答':preview?'预览模式，请从个人链接作答':'待翻译';
      return;
    }
    const note=el('textarea');note.rows=2;note.maxLength=2000;note.value=d.note;note.disabled=lock;
    note.setAttribute('aria-label',titles[m]+' 备注');note.placeholder=row.kind==='data'?'测量结果或依据（选填）':'位置或依据（选填）';
    const send=button('',async()=>{
      saving.add(m);d.error='';drawAnswer(m);updateNav();
      try{
        const saved=await reviewAPI('rubric_submit',token,{
          id:row.id,model:m,choices:d.choices,note:d.note,media:c.media,candidate_sha256:c.candidate_sha256,
          rev:old?.rev??revisions[row.id]?.[m]??0
        });
        (answers[row.id]??={})[m]=saved;
        drafts.delete(m+':'+row.id);
      }catch(e){d.error=e.message}
      finally{saving.delete(m);drawAnswer(m);updateNav()}
    },'primary save');
    function update(){
      const ready=donePath(row,d),unchanged=old&&old.note===d.note&&String(old.choices)===String(d.choices);
      send.disabled=lock||!ready||!!unchanged;
      send.textContent=lock?'保存中…':unchanged?'已保存':(old?'更新 ':'保存 ')+titles[m]+' 判断';
      status.classList.toggle('error',!!d.error);
      status.textContent=d.error||(unchanged?'已保存 · '+label(row,old.verdict):
        ready?'待保存 · '+label(row,valueOf(row,d.choices)):d.choices.length?'请继续回答下一档':'待作答');
    }
    note.oninput=()=>{d.note=note.value;update()};
    container.append(note,send);update();
  }
  function updateNav(){
    $('totals').replaceChildren(...models.map(m=>el('span',titles[m]+'　'+rows.filter(row=>complete(row,m)).length+' / '+rows.length)));
    $('pick').replaceChildren(...rows.map((row,i)=>{
      const name=row.original.zh||row.original.title||row.id;
      const mark=preview?'':models.every(m=>complete(row,m))?'✓ ':models.some(m=>complete(row,m))?'◐ ':'';
      return new Option(mark+(i+1)+' / '+rows.length+'　'+row.section+' · '+name,String(i));
    }));
    $('pick').selectedIndex=index;
    $('prev').disabled=!!saving.size||index===0;
    $('next').disabled=!!saving.size||index===rows.length-1;
    $('pick').disabled=!!saving.size;
    $('pending').hidden=preview;
    $('pending').disabled=!!saving.size||!rows.some((row,i)=>i!==index&&pending(row));
    $('result').textContent=preview?'当前为只读预览。分发后，每条判据可分别保存 Neon 与 Astra 的判断。':
      rows.every(r=>models.every(m=>complete(r,m)))?'本组两份成品均已审核完成。':
      available.length<2?'尚未到达的成品保持未判。刷新页面可加载新成品。':'两份判断分别保存，切换判据时未保存的选择仅保留在本页。';
  }
  function show(i){
    index=i;
    const row=rows[i],q=row.questions?.[0];
    $('tags').textContent=[row.section,row.id,row.kind==='data'?'数据检查':row.kind==='levels'?'分档判据':'视觉判据',
      row.original.key?'关键项':null].filter(Boolean).join('  ·  ');
    $('question').textContent=q?.question||'等待独立模型翻译';
    $('clause').hidden=!q?.text;
    $('clause').textContent=q?.text||'';
    $('hint').textContent=row.kind==='data'?'请依据工程测量结果作答。仅凭全身视频无法确认时，请保留未判。':'';
    $('mapping').textContent=row.kind==='defect'?'是 → defect = true　　否 → defect = false':
      row.kind==='data'?'是 → defect = false　　否 → defect = true':
      row.targets.length===1?'是 → 1　　否 → 0':'是 → 1　　否 → 继续判断 0.5 档，再否 → 0';
    $('original').open=false;
    $('source-text').textContent=row.original.defect||row.original.method||row.original.description||'';
    $('original').querySelector('pre').textContent=JSON.stringify(row.original,null,2);
    reference(row);
    for(const m of models)drawAnswer(m);
    updateNav();
  }
  $('original').ontoggle=()=>{$('original').querySelector('summary').textContent=$('original').open?'收起原文':'展开原文'};
  $('pick').onchange=e=>show(Number(e.target.value));
  $('prev').onclick=()=>show(index-1);$('next').onclick=()=>show(index+1);
  $('pending').onclick=()=>{
    for(let n=1;n<rows.length;n++){const i=(index+n)%rows.length;if(pending(rows[i])){show(i);return}}
  };
  show(index);
  $('workspace').hidden=false;$('load').hidden=true;
})().catch(error=>{document.getElementById('load').textContent=error.message});
