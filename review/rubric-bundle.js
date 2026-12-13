'use strict';
// Build from the static template, never the live document (login state, signed URLs, etc).
async function downloadRubric(view,report){
  if(view.rows.some(r=>!r.questions?.length))throw Error('翻译完成后才能下载离线页。');
  const paths=new Map();
  function asset(path){
    if(!path)return null;
    const name=path.split('/').at(-1);
    if(!path.startsWith('/api/rubric-media/')||!(/^[a-f0-9]{64}\.(?:mp4|png|jpg|jpeg|webp|gif)$/).test(name))
      throw Error('素材地址有误，请刷新后重试。');
    paths.set(name,path);
    return name;
  }
  const {title,task,axis,round,version,name,pending,model,rubric_sha256,answers,revisions}=view;
  const data={title,task,axis,round,version,name,pending,model,rubric_sha256,answers,revisions,
    localId:crypto.randomUUID(),reference:asset(view.reference),candidates:{},
    rows:view.rows.map(({id,kind,section,refs,targets,original,translation,questions,reference,evidence,axis,part,captures})=>({
      id,kind,section,refs,targets,original,translation,questions,reference,
      axis,part,captures:captures&&Object.fromEntries(Object.entries(captures).map(([m,list])=>[
        m,list.map(({label,url,overview})=>({label,url:asset(url),overview}))
      ])),
      evidence:evidence.map(({label,url})=>({label,url:asset(url)}))
    }))};
  for(const key of RubricCSV.models){
    const candidate=view.candidates[key];
    if(!candidate)continue;
    const url=asset(candidate.url);
    if(url!==candidate.media)throw Error('视频版本有误，请刷新后重试。');
    data.candidates[key]={media:url,url,candidate_sha256:candidate.candidate_sha256};
  }
  const json=JSON.stringify(data).replaceAll('<','\\u003c');
  report('正在准备离线页…');
  const host=await reviewHost();
  const versionTag='?v=capture2';
  async function source(file){
    const res=await fetch(file+versionTag,{signal:AbortSignal.timeout(30000),cache:'no-cache'});
    if(!res.ok)throw Error('无法读取离线页模板，请刷新重试。');
    return res.text();
  }
  const [template,style,layout,csv,local,review]=await Promise.all(
    ['rubric.html','review.css','rubric.css','rubric-csv.js','rubric-local.js','rubric.js'].map(source));
  const csp='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src blob: data:; media-src blob: data:; base-uri \'none\'; form-action \'none\'">';
  const body=template.split('</body>')[0]
    .replace(/<link rel="stylesheet"[^>]*>|<script defer src="[^"]+"><\/script>/g,'')
    .replace(' href="admin#rubric"','')
    .replace('<meta charset="utf-8">','<meta charset="utf-8">'+csp)
    .replace('</head>',()=>'<style>'+style+'\n'+layout+'</style></head>');
  if(!body.includes(csp)||!body.includes('id="offline-download"')||/<script| (?:src|href)=/i.test(body))
    throw Error('模板版本已变更，请刷新重试。');
  const chunks=[body,'<script type="application/json" id="offline-data">',json,'</script>'];
  const queue=Array.from(paths);
  let done=0;
  async function collect(){
    while(queue.length){
      const [name,path]=queue.shift();
      let blob;
      for(let attempt=0;attempt<3;attempt++){
        try{
          const res=await fetch(host+path,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(180000)});
          if(!res.ok)throw Error();
          blob=await res.blob();
          if(await RubricCSV.hash(blob)!==name.split('.')[0])throw Error();
          break;
        }catch{
          if(attempt===2){
            queue.length=0;
            throw Error('素材 '+name.slice(0,8)+' 下载或校验失败，请刷新重试。');
          }
          await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));
        }
      }
      const encoded=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result.slice(reader.result.indexOf(',')+1));
        reader.onerror=()=>reject(reader.error);
        reader.readAsDataURL(blob);
      });
      chunks.push('<script type="application/octet-stream" id="asset-'+name+'">',encoded,'</script>');
      report('正在打包参考和成品 '+(++done)+' / '+paths.size);
    }
  }
  const jobs=await Promise.allSettled(Array.from({length:Math.min(3,paths.size)},collect));
  for(const job of jobs)if(job.status==='rejected')throw job.reason;
  chunks.push('<script>',csv,'\n',local,'\n',review,
    '\nstartRubric(JSON.parse(document.getElementById("offline-data").textContent));</script></body></html>');
  const file=new Blob(chunks,{type:'text/html;charset=utf-8'});
  RubricCSV.download(file,RubricCSV.filename(data)+'-review.html');
  report('已生成离线页 · '+(file.size/1048576).toFixed(1)+' MB · 包含 '+paths.size+' 份素材，请妥善保管。');
}
