'use strict';
function startRubric(data,online){
  const $=id=>document.getElementById(id);
  const el=(tag,text,cls='')=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const button=(text,fn,cls='')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b};
  const models=RubricCSV.models,titles={neon:'Neon',astra:'Astra'};
  const preview=!!online?.preview;
  $('back').hidden=!preview;
  function report(text,error=false){
    $('file-status').textContent=text;
    $('file-status').classList.toggle('error',error);
  }
  data.answers=Object.assign(Object.create(null),data.answers);
  const local=online?null:localRubric(data,report);
  const {rows,candidates,revisions}=data;
  const answers=data.answers;
  const hasCaptures=rows.some(row=>row.captures);
  const comparison=document.querySelector('.r-comparison');
  if(hasCaptures&&!candidates.neon)comparison.classList.add('r-pair');
  const axes={modeling:'建模',grooming:'被毛',rigging:'绑定与动画'};
  const jumps=el('div',undefined,'r-buttons r-axis');
  if(hasCaptures){
    for(const [axis,title] of Object.entries(axes)){
      const indices=rows.flatMap((r,i)=>r.axis===axis?[i]:[]);
      if(!indices.length)continue;
      const jump=button(title+' '+indices.length,()=>show(indices.find(i=>pending(rows[i]))??indices[0]));
      jump.dataset.axis=axis;jumps.append(jump);
    }
    document.querySelector('.r-controls').prepend(jumps);
  }
  const complete=(row,m)=>!!answers[row.id]?.[m];
  const readyFor=(row,m)=>!!candidates[m]&&(!row.captures||row.captures[m]?.length||candidates[m].url.endsWith('.mp4'));
  const pending=row=>models.some(m=>readyFor(row,m)&&!complete(row,m));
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
  if(local){
    document.body.classList.add('r-offline');
    document.querySelector('header span').textContent='Ultra 3D · 离线';
    document.title='离线审核 · '+data.title;
  }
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
    screen.replaceChildren(item);item.src=local?local.media(path):online.host+path;
  }
  function displayCandidate(m){
    const c=candidates[m],box=$(m);
    const label=box.querySelector('small');
    label.textContent=c?(c.candidate_sha256?'成品 ':'视频 ')+(c.candidate_sha256||c.media).slice(0,8):'待就绪';
    label.title=c?.candidate_sha256||c?.media||'';
    const screen=box.querySelector('.r-screen');
    if(c&&hasCaptures&&!c.localFile){
      const films=el('div',undefined,'r-buttons r-shots');
      films.id=m+'-shots';
      screen.after(films);
      return;
    }
    if(!c&&data.version?.includes(titles[m]+' 全部取证中')){
      label.textContent='成品已回收';screen.replaceChildren(el('span','取证中'));return;
    }
    if(c||!local)return media(screen,c?.url,titles[m]);
    const input=el('input');input.type='file';input.accept='.mp4,video/mp4';input.hidden=true;
    const choose=button('选择 '+titles[m]+' MP4',()=>input.click(),'local-video');
    input.onchange=async()=>{
      const file=input.files[0];input.value='';
      if(!file)return;
      choose.disabled=true;choose.textContent='正在校验…';
      try{
        report('');
        await local.attach(m,file);
        candidates[m].localFile=true;
        comparison.classList.remove('r-pair');
        for(const row of rows)drafts.delete(m+':'+row.id);
        displayCandidate(m);drawAnswer(m);updateNav();
      }catch(error){report(error.message,true)}
      finally{choose.disabled=false;choose.textContent='选择 '+titles[m]+' MP4'}
    };
    screen.replaceChildren(choose,input);
  }
  for(const m of models)displayCandidate(m);
  function showCaptures(row,m){
    const shots=$(m+'-shots');
    if(!shots)return;
    const c=candidates[m],screen=$(m).querySelector('.r-screen');
    const tracks=[...(row.captures?.[m]||[])];
    if(c.url.endsWith('.mp4'))tracks.push({label:'成品视频',url:c.url,video:true});
    if(!tracks.length){shots.replaceChildren();screen.replaceChildren(el('span','本专项取证中'));return}
    let detail=0,whole=0;
    const description=el('small',undefined,'r-shot-caption');
    const buttons=tracks.map(({url,label,overview,video},i)=>{
      const type=url.endsWith('.gif')?'动图':'图';
      const extra=label.startsWith('补充参考 · ')&&label.split(' · ')[1];
      const title=video||url.endsWith('.mp4')?'全身动作':extra?extra+type:overview?'整体'+type+' '+(++whole):type+' '+(++detail);
      const b=button(title,()=>{
        buttons.forEach((item,j)=>item.setAttribute('aria-pressed',String(i===j)));
        media(screen,url,titles[m]+' · '+label);
        description.textContent=label;
      });
      b.title=label;return b;
    });
    shots.replaceChildren(...buttons,description);buttons[0].click();
  }
  function reference(row){
    const tracks=row.evidence.map((e,i)=>[e.url,(e.url.endsWith('.mp4')?'片段 ':e.label.endsWith('_strip.jpg')?'序列 ':'特写 ')+(i+1),e.label]);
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
  function label(row,value){
    return (row.kind==='levels'?'value':'defect')+' = '+value;
  }
  function drawAnswer(m){
    const row=rows[index],container=$(m).querySelector('.r-decision');
    const d=currentDraft(row,m),old=answers[row.id]?.[m],c=candidates[m];
    const lock=!readyFor(row,m) || preview || !row.questions || saving.has(m);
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
    if(c&&!readyFor(row,m)){status.textContent='本专项取证到达后可作答';return}
    if(!c||preview||!row.questions){
      status.textContent=!c?(local?'选择本机视频后可作答':'成品到达后可作答'):preview?'预览模式，请从个人链接作答':'待翻译';
      return;
    }
    const note=el('textarea');note.rows=2;note.maxLength=2000;note.value=d.note;note.disabled=lock;
    note.setAttribute('aria-label',titles[m]+' 备注');note.placeholder=row.kind==='data'?'测量结果或依据（选填）':'位置或依据（选填）';
    const send=button('',async()=>{
      saving.add(m);d.error='';drawAnswer(m);updateNav();
      try{
        const entry={
          id:row.id,model:m,choices:d.choices,note:d.note,media:c.media,candidate_sha256:c.candidate_sha256,
          rev:old?.rev??revisions[row.id]?.[m]??0
        };
        if(local){
          local.save(entry);
          local.remember(m);
        }else{
          const saved=await online.submit(entry);
          (answers[row.id]??={})[m]=saved;
          (revisions[row.id]??={})[m]=saved.rev;
        }
        drafts.delete(m+':'+row.id);
      }catch(e){d.error=e.message}
      finally{saving.delete(m);drawAnswer(m);updateNav()}
    },'primary save');
    const discard=button('取消修改',()=>{drafts.delete(m+':'+row.id);drawAnswer(m)},'r-discard');
    function update(){
      const ready=donePath(row,d),unchanged=old&&old.note===d.note&&String(old.choices)===String(d.choices);
      discard.hidden=lock||!!unchanged||(!old&&!d.choices.length&&!d.note);
      send.disabled=lock||!ready||!!unchanged;
      send.textContent=lock?'保存中…':unchanged?'已保存':(old?'更新 ':'保存 ')+titles[m]+' 判断';
      status.classList.toggle('error',!!d.error);
      status.textContent=d.error||(unchanged?'已保存 · '+label(row,old.verdict):
        ready?'待保存 · '+label(row,RubricCSV.verdict(row,d.choices)):d.choices.length?'请继续回答下一档':'待作答');
    }
    note.oninput=()=>{d.note=note.value;update()};
    container.append(note,send,discard);update();
  }
  function updateNav(){
    $('totals').replaceChildren(...models.map(m=>el('span',titles[m]+'　'+rows.filter(row=>complete(row,m)).length+' / '+rows.length)));
    $('pick').replaceChildren(...rows.map((row,i)=>{
      const name=row.original.zh||row.original.title||row.id;
      const mark=preview?'':models.every(m=>complete(row,m))?'✓ ':models.some(m=>complete(row,m))?'◐ ':'';
      return new Option(mark+(i+1)+' / '+rows.length+'　'+row.section+' · '+name,String(i));
    }));
    $('pick').selectedIndex=index;
    for(const b of jumps.children){
      b.disabled=!!saving.size;
      b.setAttribute('aria-pressed',String(b.dataset.axis===rows[index].axis));
    }
    $('prev').disabled=!!saving.size||index===0;
    $('next').disabled=!!saving.size||index===rows.length-1;
    $('pick').disabled=!!saving.size;
    $('pending').hidden=preview;
    $('pending').disabled=!!saving.size||!rows.some((row,i)=>i!==index&&pending(row));
    $('result').textContent=preview?'当前为只读预览。分发后，每条判据可分别保存 Neon 与 Astra 的判断。':
      rows.every(r=>models.every(m=>complete(r,m)))?'本组两份成品均已审核完成。':
      hasCaptures&&!candidates.neon?'Neon 证据待补充，已保存的 Astra 判断可以单独导出。':
      local?'分别保存两份判断。重新打开时，请重新选择之前从本机添加的同一份视频。':
      models.some(m=>!candidates[m])?'尚未到达的成品保持未判。刷新页面可加载新成品。':'两份判断分别保存，切换判据时未保存的选择仅保留在本页。';
  }
  function show(i){
    index=i;
    const row=rows[i],q=row.questions?.[0];
    $('tags').textContent=[row.section,row.id,row.kind==='data'?'数据检查':row.kind==='levels'?'分档判据':'视觉判据',
      row.original.key?'关键项':null].filter(Boolean).join('  ·  ');
    $('question').textContent=q?.question||'等待独立模型翻译';
    $('clause').hidden=!q?.text;
    $('clause').textContent=q?.text||'';
    $('hint').textContent=row.kind==='data'?'请依据工程测量结果作答。仅凭全身视频无法确认时，请保留未判。':
      row.section.includes('（草稿）')?'此项来自取证草稿。请仅依据当前判据和对应部位的证据作答，证据不足时可跳过。':'';
    $('mapping').textContent=row.kind==='defect'?'是 → defect = true　　否 → defect = false':
      row.kind==='data'?'是 → defect = false　　否 → defect = true':
      row.targets.length===1?'是 → 1　　否 → 0':'是 → 1　　否 → 继续判断 0.5 档，再否 → 0';
    $('original').open=false;
    $('source-text').textContent=row.original.defect||row.original.method||row.original.description||'';
    $('original').querySelector('pre').textContent=JSON.stringify(row.original,null,2);
    reference(row);
    for(const m of models){showCaptures(row,m);drawAnswer(m)}
    updateNav();
  }
  $('original').ontoggle=()=>{$('original').querySelector('summary').textContent=$('original').open?'收起原文':'展开原文'};
  $('pick').onchange=e=>show(Number(e.target.value));
  $('prev').onclick=()=>show(index-1);$('next').onclick=()=>show(index+1);
  $('pending').onclick=()=>{
    for(let n=1;n<rows.length;n++){const i=(index+n)%rows.length;if(pending(rows[i])){show(i);return}}
  };
  function unsaved(){
    for(const [i,row] of rows.entries()){
      for(const m of models){
        const d=drafts.get(m+':'+row.id),old=answers[row.id]?.[m];
        if(d&&(String(old?.choices||[])!==String(d.choices)||(old?.note||'')!==d.note))return {i,m};
      }
    }
  }
  window.addEventListener('beforeunload',e=>{
    if(unsaved()||saving.size){e.preventDefault();e.returnValue=''}
  });
  const download=$('offline-download'),sendCSV=$('csv-export'),loadCSV=$('csv-import'),input=$('csv-file');
  download.hidden=!!local;
  download.disabled=rows.some(r=>!r.questions);
  loadCSV.hidden=preview;
  $('file-hint').textContent=local?'离线作答仅保存在本机，关闭或换电脑前请导出 CSV。导入时跳过未答项。':
    preview?'下载后可离线作答。CSV 模板每条判据按模型分两行。':'导入会写入本次分发。空白项保留原状，verdict 根据答案计算。';
  async function files(fn){
    if(saving.size)return report('请等待当前判断保存完成。',true);
    const dirty=unsaved();
    if(dirty){
      show(dirty.i);
      return report('第 '+(dirty.i+1)+' 条的 '+titles[dirty.m]+' 判断尚未保存，请先保存。',true);
    }
    report('');
    const controls=$('workspace').querySelectorAll('nav,article,.r-comparison,.r-files');
    controls.forEach(n=>n.inert=true);
    try{await fn()}catch(e){report(e.message,true)}
    finally{controls.forEach(n=>n.inert=false)}
  }
  download.onclick=()=>files(()=>online.download(data,report));
  sendCSV.onclick=()=>files(()=>{
    RubricCSV.save(data);report('已导出 '+rows.length*2+' 行，包含两份成品的答案和备注。');
  });
  loadCSV.onclick=()=>input.click();
  input.onchange=()=>{
    const file=input.files[0];input.value='';
    if(!file)return;
    files(async()=>{
      const entries=await RubricCSV.readFile(file,data,!!online);
      if(!entries)return;
      if(online){
        await online.importCSV(entries);
        location.reload();
        return;
      }
      for(const entry of entries)local.save(entry);
      report('已导入 '+entries.length+' 条判断。');
      for(const m of new Set(entries.map(e=>e.model)))local.remember(m);
      drafts.clear();show(index);
    });
  };
  show(index);
  $('workspace').hidden=false;$('load').hidden=true;
}
