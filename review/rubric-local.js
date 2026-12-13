'use strict';
// Only embedded in the downloaded HTML. Local cache is scoped to this copy and product.
function localRubric(data,report){
  const urls=new Map(),rows=new Map(data.rows.map(row=>[row.id,row]));
  const key=m=>'rubric:'+data.localId+':'+m+':'+data.candidates[m].media;
  function media(name){
    if(!urls.has(name)){
      const source=document.getElementById('asset-'+name);
      if(!source)throw Error('缺少内嵌素材，请重新下载。');
      const raw=atob(source.textContent);
      const bytes=new Uint8Array(raw.length);
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
      const ext=name.split('.').at(-1);
      const type=ext==='mp4'?'video/mp4':'image/'+(ext==='jpg'?'jpeg':ext);
      urls.set(name,URL.createObjectURL(new Blob([bytes],{type})));
      source.remove();
    }
    return urls.get(name);
  }
  function save(entry){
    const {id,model,choices,note}=entry,c=data.candidates[model],row=rows.get(id);
    const result={choices:choices.slice(),note,model,media:c.media,candidate_sha256:c.candidate_sha256,
      translation:row.translation,verdict:RubricCSV.verdict(row,choices),at:new Date().toISOString(),
      rev:data.revisions[id]?.[model]??0};
    (data.answers[id]??={})[model]=result;
    return result;
  }
  function remember(m){
    try{
      const list=[];
      for(const {id} of data.rows){
        const a=data.answers[id]?.[m];
        if(a)list.push({id,...a});
      }
      localStorage.setItem(key(m),JSON.stringify(list));
    }catch{
      report('本机缓存不可用，当前进度仅在本页保留。请在关闭前导出 CSV。',true);
    }
  }
  function restore(m){
    if(!data.candidates[m])return;
    try{
      const list=JSON.parse(localStorage.getItem(key(m))||'[]');
      for(const a of list){
        const row=rows.get(a.id);
        if(!row||a.model!==m||a.media!==data.candidates[m].media||a.translation!==row.translation||
          typeof a.note!=='string'||!Array.isArray(a.choices))continue;
        a.verdict=RubricCSV.verdict(row,a.choices);
        (data.answers[row.id]??={})[m]=a;
      }
    }catch{report('无法读取本机进度。请用 CSV 续审并及时导出。',true)}
  }
  async function attach(m,file){
    if(!file.size||!file.name.toLowerCase().endsWith('.mp4')||await file.slice(4,8).text()!=='ftyp')
      throw Error('请选择有效的 MP4 文件。');
    const name=(await RubricCSV.hash(file))+'.mp4';
    if(data.candidates[m]||name===data.reference||Object.values(data.candidates).some(c=>c.media===name))
      throw Error('请分别选择不同的 Neon 和 Astra 成品，不能重复使用参考视频。');
    urls.set(name,URL.createObjectURL(file));
    data.candidates[m]={url:name,media:name,candidate_sha256:null};
    restore(m);
  }
  for(const m of RubricCSV.models)restore(m);
  return {media,save,remember,attach};
}
