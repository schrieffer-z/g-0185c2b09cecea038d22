'use strict';
// Pure CSV and verdict logic shared by the networked pages and the standalone HTML.
const RubricCSV=(()=>{
  const models=['neon','astra'];
  const fields=['criterion_id','model','answer','answer_2','verdict','note','reviewer','section','question','question_2',
    'kind','task','round_id','rubric_sha256','translation_sha256','media_sha256','candidate_sha256','rev','answered_at'];
  const required=['criterion_id','model','answer','answer_2','note','reviewer','task','round_id','rubric_sha256',
    'translation_sha256','media_sha256','candidate_sha256','rev'];
  const check=(ok,message)=>{if(!ok)throw Error(message)};
  const safeName=value=>String(value).replace(/[^\w\u3400-\u9fff.-]+/g,'_').slice(0,90);
  function download(blob,name){
    const link=document.createElement('a');
    link.download=name;
    link.href=URL.createObjectURL(blob);
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  function filename(data){
    return safeName([data.task,data.axis,data.round?.slice(0,8),data.name].filter(Boolean).join('-'));
  }
  function verdict(row,choices){
    check(choices.length===(row.targets.length===2&&choices[0]===false?2:1)
      && choices.every(v=>typeof v==='boolean'),'回答路径不完整或存在多余的第二个答案');
    if(row.kind==='defect')return choices[0];
    if(row.kind==='data')return !choices[0];
    return choices[0]?1:choices[1]?0.5:0;
  }
  // Quote all cells. Escape formula prefixes reversibly, including pre-existing apostrophes.
  const guard=/^(?:'|[\t\r\n]|[\s\uFEFF]*[=+@\-＝＋＠－])/u;
  function quote(value){
    const text=String(value??'');
    return '"'+(guard.test(text)?"'":'')+text.replaceAll('"','""')+'"';
  }
  function parse(text){
    text=text.replace(/^\ufeff/,'');
    const lines=[];
    let row=[],cell='',quoted=false,closed=false;
    function pushCell(){
      row.push(cell.startsWith("'")&&guard.test(cell.slice(1))?cell.slice(1):cell);
      cell='';closed=false;
    }
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(quoted){
        if(c!=='"')cell+=c;
        else if(text[i+1]==='"'){cell+='"';i++}
        else {quoted=false;closed=true}
      }else if(c===',')pushCell();
      else if(c==='\r'||c==='\n'){
        pushCell();if(row.some(v=>v!==''))lines.push(row);row=[];
        if(c==='\r'&&text[i+1]==='\n')i++;
      }else if(c==='"'&&!cell&&!closed)quoted=true;
      else {check(!closed&&c!=='"','CSV 的引号格式有误');cell+=c}
    }
    check(!quoted,'CSV 的引号未闭合');
    if(row.length||cell||closed){pushCell();lines.push(row)}
    const header=lines.shift()||[];
    check(header.length===new Set(header).size&&required.every(k=>header.includes(k)),
      'CSV 表头不完整，请使用本页导出的 UTF-8 CSV');
    return lines.map((cells,i)=>{
      check(cells.length===header.length,'第 '+(i+2)+' 行列数不符');
      return Object.fromEntries(header.map((k,j)=>[k,cells[j]]));
    });
  }
  const yesNo=x=>x===true?'是':x===false?'否':'';
  const question=q=>q?[q.question,q.text].filter(Boolean).join(' '):'';
  const sha=c=>c?.media?.split('.')[0]||'';
  const owner=(data,row)=>row.person||data.name||'';
  function revision(data,id,m){
    return data.revisions[id]?.[m]??data.answers[id]?.[m]?.rev??0;
  }
  function serialize(data){
    const lines=[fields.join(',')];
    for(const row of data.rows){
      for(const m of models){
        const a=data.answers[row.id]?.[m], c=data.candidates[m];
        const cells=[row.id,m,yesNo(a?.choices[0]),yesNo(a?.choices[1]),a?verdict(row,a.choices):'',a?.note,
          owner(data,row),row.section,question(row.questions?.[0]),question(row.questions?.[1]),row.kind,
          data.task,data.round,data.rubric_sha256,row.translation,sha(c),c?.candidate_sha256,revision(data,row.id,m),a?.at];
        lines.push(cells.map(quote).join(','));
      }
    }
    return '\ufeff'+lines.join('\r\n')+'\r\n';
  }
  function save(data){
    download(new Blob([serialize(data)],{type:'text/csv;charset=utf-8'}),filename(data)+'-review.csv');
  }
  function fromRound(result){
    const candidates={},answers=Object.create(null),revisions=Object.create(null);
    for(const [m,product] of Object.entries(result.products)){
      if(product.candidate)candidates[m]=product.candidate;
      for(const row of product.verdicts){
        (revisions[row.id]??={})[m]=row.rev;
        if(row.answer)(answers[row.id]??={})[m]=row.answer;
      }
    }
    return {title:result.title,round:result.id,task:result.task,axis:result.axis,rubric_sha256:result.rubric_sha256,
      rows:result.products.neon.verdicts,answers,revisions,candidates};
  }
  function answer(value){
    if(['是','true','yes','1'].includes(value.trim().toLowerCase()))return true;
    if(['否','false','no','0'].includes(value.trim().toLowerCase()))return false;
    throw Error('答案请填“是”或“否”');
  }
  function plan(data,text){
    const entries=parse(text),byId=new Map(data.rows.map(r=>[r.id,r])),seen=new Set();
    const records=[];
    let changed=0,skipped=0,unassigned=false;
    for(const [i,item] of entries.entries()){
      const id=item.criterion_id,m=item.model.toLowerCase(),row=byId.get(id),c=data.candidates[m];
      try{
        check(item.task===data.task&&item.rubric_sha256===data.rubric_sha256,'题库或任务不匹配');
        check(!item.round_id||item.round_id===data.round,'分发批次不匹配');
        check(row&&models.includes(m),'判据或模型不在本次审核范围内');
        check(item.translation_sha256===row.translation,'判据译文已变更');
        check(!seen.has(m+':'+id),'判据和模型重复');seen.add(m+':'+id);
        const person=owner(data,row);
        if(item.round_id)check(person===item.reviewer,'审核人不匹配');
        if(!item.answer.trim()){
          check(!item.answer_2.trim()&&!item.note.trim()&&!item.verdict?.trim(),'缺少首个答案，请核对这一行');
          skipped++;continue;
        }
        check(c,'请先添加对应的 '+m+' 成品视频');
        check(item.media_sha256&&item.media_sha256===sha(c)&&
          (!item.candidate_sha256||item.candidate_sha256===c.candidate_sha256),'视频或成品版本不匹配');
        const choices=[answer(item.answer)];
        if(item.answer_2.trim())choices.push(answer(item.answer_2));
        verdict(row,choices); // CSV verdict is derived, never authoritative.
        check(item.note.length<=2000,'备注超过 2000 字');
        const old=data.answers[id]?.[m];
        if(old&&String(old.choices)===String(choices)&&old.note===item.note){skipped++;continue}
        const rev=revision(data,id,m);
        check(String(rev)===item.rev,'已有更新，请重新导出或下载最新审核页');
        if(old)changed++;
        if(!item.round_id&&data.round)unassigned=true;
        records.push({id,model:m,choices,note:item.note,person,media:c.media,candidate_sha256:c.candidate_sha256??null,
          rev,translation:row.translation});
      }catch(e){throw Error('第 '+(i+2)+' 行（'+id+' · '+m+'）'+e.message)}
    }
    return {records,changed,skipped,unassigned};
  }
  async function readFile(file,data,online){
    check(file.size<=32*1024*1024,'CSV 文件过大');
    const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    const {records,changed,unassigned}=plan(data,text);
    check(records.length,'没有需要导入的答案。空白行和相同答案已跳过。');
    const msg=['新增 '+(records.length-changed)+' 条，修改 '+changed+' 条。未答项保留原状。',
      unassigned?'此表来自独立题库，将按本轮的判据分工记录到各审核人名下。':'',
      online?'确认写入线上分发「'+data.title+'」？':'确认导入此离线页？'].filter(Boolean).join('\n');
    return confirm(msg)?records:null;
  }
  function payload(data,records){
    return {round:data.round,task:data.task,rubric_sha256:data.rubric_sha256,records};
  }
  async function hash(blob){
    const bytes=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
    return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
  }
  return {models,save,serialize,fromRound,plan,readFile,download,filename,verdict,payload,hash};
})();
