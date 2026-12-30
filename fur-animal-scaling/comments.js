'use strict';

// Keep pasted images as local blobs, separate from the existing issue flags.
const bodyComments=(()=>{
  let database;
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('fur-animal-scaling:comments'):null;
  if (channel) channel.onmessage=async ({data:id})=>{
    try {
      const n=await count(id);
      displayActions.countChanged(id,n);
      for (const btn of all('.comment-link')) if (btn.dataset.card===id) setCount(btn,n);
    } catch { /* The editor and export verify browser storage separately. */ }
  };
  function openDB() {
    if (!database) database=new Promise((resolve,reject)=>{
      const req=indexedDB.open('fur-animal-scaling:body-comments',1);
      req.onupgradeneeded=()=>{
        const store=req.result.createObjectStore('comments',{keyPath:'id',autoIncrement:true});
        store.createIndex('card','card');
      };
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    return database;
  }
  async function query(mode,operation) {
    const db=await openDB();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('comments',mode);
      const req=operation(tx.objectStore('comments'));
      tx.oncomplete=()=>resolve(req.result);
      tx.onabort=()=>reject(tx.error);
    });
  }
  function count(id) {
    return query('readonly',s=>s.index('card').count(id));
  }
  // Read only the index keys, including cards beyond the current page.
  async function totals() {
    const counts=new Map();
    await query('readonly',s=>{
      const req=s.index('card').openKeyCursor();
      req.onsuccess=()=>{
        const cursor=req.result;
        if (!cursor) return;
        counts.set(cursor.key,(counts.get(cursor.key)||0)+1);
        cursor.continue();
      };
      return req;
    });
    return counts;
  }
  function shortcut(x) {
    const btn=node('button','comment-link','评论');
    btn.dataset.card=x.card_id;
    btn.setAttribute('aria-label','查看或添加评论 · '+x.name);
    btn.onclick=()=>showDetail(x,true);
    count(x.card_id)
      .then(n=>setCount(btn,n)).catch(()=>{ /* Show storage errors in the editor. */ });
    return btn;
  }
  function setCount(btn,n) {
    displayActions.countChanged(btn.dataset.card,n);
    btn.textContent=n?'评论 '+n:'评论';
    btn.classList.toggle('has-comments',n>0);
  }
  function mount(parent,card) {
    const dialog=$('#detail');
    const panel=node('section','comments');
    const title=node('label','comment-title','评论');
    const input=node('textarea');
    input.id='comment-text';
    title.htmlFor=input.id;
    input.rows=3;
    input.placeholder='写下评论，也可以直接粘贴截图…';
    const editor=node('div','comment-editor');
    const previews=node('div','comment-images');
    const toolbar=node('div','comment-tools');
    const picker=node('input');
    picker.type='file';picker.accept='image/*';picker.multiple=true;picker.hidden=true;
    const add=node('button','attach','＋ 添加图片');
    const cancel=node('button','','取消编辑');
    const save=node('button','save-comment','保存评论');
    const status=node('div','comment-status');
    status.setAttribute('role','status');
    const list=node('div','comment-list');
    toolbar.append(picker,add,cancel,save);
    editor.append(input,previews,toolbar);
    panel.append(title,editor,status,list);
    parent.append(panel);

    let entries=[], editing=null, files=[], busy=false, loaded=false;
    const urls=new Set();
    function clearImages(container) {
      for (const img of container.querySelectorAll('img')) {
        URL.revokeObjectURL(img.src);
        urls.delete(img.src);
      }
      container.replaceChildren();
    }
    function images(container,items,removable=false) {
      clearImages(container);
      items.forEach((file,i)=>{
        const wrap=node('div','comment-thumb');
        const view=node('button','view-image');
        const img=node('img');
        img.alt='查看附图 '+(i+1);
        img.src=URL.createObjectURL(file);
        urls.add(img.src);
        view.append(img);
        view.onclick=()=>{
          const zoom=node('dialog','comment-zoom');
          const close=node('button','close','×');
          close.setAttribute('aria-label','关闭大图');
          zoom.append(img.cloneNode(),close);
          document.body.append(zoom);
          zoom.onclick=()=>zoom.close();
          zoom.onclose=()=>zoom.remove();
          zoom.showModal();
        };
        wrap.append(view);
        if (removable) {
          const remove=node('button','remove-image','×');
          remove.setAttribute('aria-label','移除附图 '+(i+1));
          remove.onclick=()=>{files.splice(i,1);refresh()};
          wrap.append(remove);
        }
        container.append(wrap);
      });
    }
    function dirty() {
      return editing ? input.value!==editing.text || files.length!==editing.files.length ||
        files.some((f,i)=>f!==editing.files[i]) : Boolean(input.value.trim()||files.length);
    }
    function update() {
      save.disabled=busy || !loaded || !(input.value.trim()||files.length);
      input.readOnly=busy;
      cancel.hidden=!editing;
      save.textContent=editing?'保存修改':'保存评论';
      for (const btn of panel.querySelectorAll('button:not(.save-comment)')) btn.disabled=busy;
    }
    function refresh() {
      images(previews,files,true);
      update();
    }
    function edit(entry) {
      editing=entry;
      input.value=entry?.text||'';
      files=entry?[...entry.files]:[];
      status.textContent='';
      refresh();
      if (entry) input.focus();
    }
    function attach(items) {
      if (busy) return;
      const pics=[...items].filter(f=>f.type.startsWith('image/'));
      if (!pics.length) {status.textContent='请选择图片文件';return}
      files.push(...pics);
      status.textContent='';
      refresh();
    }
    add.onclick=()=>picker.click();
    picker.onchange=()=>{if (picker.files.length) attach(picker.files);picker.value=''};
    input.oninput=update;
    cancel.onclick=()=>edit(null);
    dialog.onpaste=e=>{
      const clipboard=e.clipboardData;
      if (!clipboard) return;
      const pics=[...clipboard.files].filter(f=>f.type.startsWith('image/'));
      if (!pics.length) {
        for (const item of clipboard.items||[]) {
          if (item.kind==='file' && item.type.startsWith('image/')) {
            const file=item.getAsFile();
            if (file) pics.push(file);
          }
        }
      }
      if (pics.length) {e.preventDefault();attach(pics)}
    };
    function draw() {
      clearImages(list);
      displayActions.countChanged(card,entries.length);
      title.textContent=entries.length?'评论 · '+entries.length:'评论';
      for (const btn of all('.comment-link')) {
        if (btn.dataset.card===card) setCount(btn,entries.length);
      }
      for (const entry of entries.slice().sort((a,b)=>b.time-a.time)) {
        const row=node('article','comment');
        const head=node('div','comment-head');
        const change=node('button','','编辑');
        const del=node('button','','删除');
        head.append(node('time','',new Date(entry.time).toLocaleString('zh-CN')),change,del);
        change.onclick=()=>{
          if (!dirty() || confirm('放弃当前未保存的内容？')) edit(entry);
        };
        del.onclick=()=>{
          if (confirm('删除这条评论和附图？')) write(entry,true);
        };
        row.append(head);
        if (entry.text) row.append(node('div','comment-text',entry.text));
        if (entry.files.length) {
          const group=node('div','comment-images');
          images(group,entry.files);
          row.append(group);
        }
        list.append(row);
      }
    }
    async function write(entry,remove=false) {
      busy=true;
      update();
      status.textContent=remove?'正在删除…':'正在保存…';
      try {
        const id=await query('readwrite',s=>remove?s.delete(entry.id):s.put(entry));
        channel?.postMessage(card);
        if (!remove) entry.id=id;
        entries=entries.filter(c=>c.id!==entry.id);
        if (!remove) entries.push(entry);
        if (!remove || editing?.id===entry.id) edit(null);
        draw();
        status.textContent=remove?'评论已删除':'已保存到此浏览器';
      } catch {
        status.textContent='操作失败，请检查浏览器存储权限和剩余空间后重试';
      } finally {
        busy=false;
        update();
      }
    }
    save.onclick=()=>write({...editing,card,text:input.value,files,time:Date.now()});
    update();
    query('readonly',s=>s.index('card').getAll(card)).then(rows=>{
      if (!panel.isConnected) return;
      entries=rows;
      loaded=true;
      draw();
      update();
    }).catch(()=>{status.textContent='无法读取评论，请允许浏览器存储后刷新'});
    return {
      input,
      canClose:()=>!busy && (!dirty() || confirm('评论还没有保存，确定放弃吗？')),
      dispose(){
        dialog.onpaste=null;
        for (const url of urls) URL.revokeObjectURL(url);
      }
    };
  }
  function exclusion(x) {
    return {card_id:x.card_id,sha256:x.sha256,name:x.name,level:x.level,family:x.family,marked:true,comments:[]};
  }
  function saveJSON(name,payload) {
    const link=node('a');
    link.download=name+'-'+Date.now()+'.json';
    link.href=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:'application/json'}));
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  async function downloadExcluded() {
    if (!data) return;
    const button=$('#export-excluded');
    button.disabled=true;
    try {
      const counts=await totals();
      const excluded=data.entries.filter(x=>x.kind==='body' && hasIssue(x.card_id) && !counts.has(x.card_id)).map(exclusion);
      if (!excluded.length) return toast('此浏览器暂无未入库白模');
      saveJSON('白模未入库',{revision:data.revision,excluded});
      toast('已导出全部 '+excluded.length+' 份未入库白模记录');
    } catch {toast('清单导出失败，请检查浏览器存储后重试')}
    finally {button.disabled=false}
  }
  async function download() {
    const button=$('#export-feedback');
    if (!data) return;
    button.disabled=true;
    try {
      const entries=await query('readonly',s=>s.getAll());
      const rows=[],excluded=[];
      for (const x of data.entries) {
        if (x.kind!=='body') continue;
        const comments=[];
        for (const c of entries.filter(c=>c.card===x.card_id)) {
          const images=[];
          for (const file of c.files) {
            images.push(await new Promise((resolve,reject)=>{
              const reader=new FileReader();
              reader.onload=()=>resolve(reader.result);
              reader.onerror=()=>reject(reader.error);
              reader.readAsDataURL(file);
            }));
          }
          if (c.text.trim() || images.length) comments.push({id:c.id,time:c.time,text:c.text,images});
        }
        if (comments.length) rows.push({card_id:x.card_id,sha256:x.sha256,name:x.name,
          marked:hasIssue(x.card_id),current:x.action,selected:displayActions.chosen(x),comments});
        else if (hasIssue(x.card_id)) excluded.push(exclusion(x));
      }
      const completedGroups=[...groups.values()].filter(g=>g.done)
        .map(({level,family,total})=>({level,family,familyName:familyName(family),total}));
      if (!rows.length && !completedGroups.length && !excluded.length) return toast('此浏览器暂无审核记录');
      saveJSON('白模评论',{revision:data.revision,rows,completedGroups,excluded});
      toast('已导出 '+rows.length+' 份评论与附图，'+completedGroups.length+' 组已完成，'+excluded.length+' 份未入库');
    }catch {toast('评论导出失败，请检查浏览器存储后重试')}
    finally {button.disabled=false}
  }
  return {mount,shortcut,count,totals,download,downloadExcluded};
})();
