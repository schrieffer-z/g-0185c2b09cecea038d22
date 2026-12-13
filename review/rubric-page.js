'use strict';
(async()=>{
  const params=new URLSearchParams(location.hash.slice(1)),pack=params.get('pack'),preview=!!pack;
  const token=preview?sessionStorage.getItem('review-admin'):params.get('assignment');
  if(!token)throw Error(preview?'请先登录管理页，再打开题库。':'请使用完整的个人审核链接。');
  const data=await reviewAPI(preview?'rubric_preview':'rubric_open',token,preview?{pack}:{});
  startRubric(data,{
    preview,host:await reviewHost(),download:downloadRubric,
    submit:entry=>reviewAPI('rubric_submit',token,entry),
    importCSV:records=>reviewAPI('rubric_csv_import',token,RubricCSV.payload(data,records))
  });
})().catch(error=>{document.getElementById('load').textContent=error.message});
