'use strict';
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const families = {
  ursidae:'bear', cattle:'cow bison buff', sheep:'goat camel sheep',
  cervidae:'ant deer elk', canidae:'dog fox wolf', equidae:'zebra donkey horse',
  felidae:'cat tiger leopard lynx lion hyena', suidae:'pig', hominidae:'ape', sciuridae:'squirrel'
};
let catalog, page = 1, album = false;
const api = async (path, options) => {
  const r = await fetch(path ? 'data/part1-skill.json' : 'data/part1.json', options);
  if (!r.ok) throw Error((await r.json().catch(()=>({}))).error || '请求失败 ' + r.status);
  return r.json();
};
function show(title, text) {
  $('#caption').textContent = title;
  $('pre').textContent = text;
  $('dialog').showModal();
  $('dialog').scrollTop = 0;
}
const img = (src, alt) => src ? `<a rel="noopener noreferrer" href="${esc(src)}" target="_blank"><img loading="lazy" src="${esc(src)}" alt="${esc(alt)}"></a>` : '';
function variant(v) {
  const a = v.action;
  const ready = a && a.duration_s >= .5;
  const proof = catalog.proof;
  const imported = proof.source.task.startsWith('zsy-'+v.id+'-') && proof.import_state === 'completed';
  const donors = v.donors.map(d=>esc(d.name)+' × '+d.count).join(' · ');
  const info = v.source === 'web' ? `<a rel="noopener noreferrer" target="_blank" href="${esc(v.link)}" title="${esc(v.author)} · ${esc(v.credit)}">来源 ↗</a>` : '';
  return `<div class="cell variant" id="${v.id}">
    <div class="ref">${img(v.image,v.label)}<span>0${v.index}　${v.source==='web'?'网图':'库内'}</span></div>
    <b title="${esc(v.fit)}">${esc(v.label)}</b>
    <small>${esc(v.species)}　${info}</small>
    <div class="line"><em>毛发</em>${v.systems} 个系统 · ${v.groom}</div>
    <small>${donors}</small>
    <div class="line"><em>细节</em>${esc(v.effect)} · ${esc(v.zone)}</div>
    <div class="line"><em>动作</em>${ready?`<b>${a.duration_s.toFixed(2)}s</b>　${esc(a.name)}`:'待补 ≥ 0.5 秒的原生动作'}</div>
    ${v.flags.filter(t=>t.includes('局部')).map(t=>'<div class="warn">'+esc(t)+'</div>').join('')}
    <div class="actions"><a href="data/part1-recipes/${v.id}.json" target="_blank" rel="noopener">原配方 ↗</a>
      <button disabled>请在 NAS 版本准备题包</button></div>
    <div class="message" role="status">${imported?'已导入 Harbor · 未启动模型':''}</div>
    ${imported?'<button data-proof="1">查看导入回执</button>':''}
  </div>`;
}
function row(b) {
  return `<article class="row"><div class="cell body">
    ${img(b.image,b.name)||'<small>原工程暂无预览</small>'}<h3>${esc(b.animal)}</h3><div>${esc(b.name)}</div>
    <small title="${b.id}">${b.id.slice(0,17)}</small>
    <small>原生动作达标 ${b.eligible} 条</small>
    ${b.variants[0].flags.filter(t=>!t.includes('局部')).map(t=>'<div class="warn">'+esc(t)+'</div>').join('')}
  </div>${b.variants.map(variant).join('')}</article>`;
}
function photo(p) {
  return `<div class="photo">${img(p.publicUrl,p.name)}
    <b>${esc(p.name)}</b> · ${esc(p.species)}
    <small>${esc(p.author)}</small>
    <a target="_blank" rel="noopener noreferrer" href="${esc(p.url)}">原图 ↗</a>
    ${p.license_url?`<a target="_blank" rel="noopener noreferrer" href="${esc(p.license_url)}">${esc(p.license)}</a>`:esc(p.license)}
  </div>`;
}
function draw() {
  const family = $('#family').value;
  const q = $('#q').value.trim().toLowerCase();
  const status = $('#status').value;
  const size = album ? 24 : 8;
  $('#status').hidden = album;
  $('#photos').setAttribute('aria-pressed',String(album));
  $('#plans').setAttribute('aria-pressed',String(!album));
  const matches = fields => fields.join(' ').toLowerCase().includes(q);
  const filtered = album ? catalog.photos.filter(p=>
    (!family || families[family].split(' ').includes(p.group)) && matches([p.id,p.name,p.species,p.author])
  ) : catalog.bodies.filter(b=>{
    if (family && family!==b.family) return false;
    if (status==='ready' && !b.eligible || status==='hold' && b.eligible) return false;
    if (status==='review' && !b.variants[0].flags.includes('原体型待复核')) return false;
    if (status==='flags' && !b.variants.some(v=>v.flags.length)) return false;
    return matches([b.id,b.name,b.animal,b.obj,...b.variants.flatMap(v=>[v.id,v.colorId,v.species,v.label,v.groom,v.effect,v.action?.name,...v.donors.map(d=>d.name)])]);
  });
  const n = filtered.length, total = Math.max(1,Math.ceil(n/size));
  page = Math.min(total,Math.max(1,page));
  const vs = album?[]:filtered.flatMap(b=>b.variants);
  const web = vs.filter(v=>v.source==='web').length;
  $('#count').textContent = album ? n+' 张' : `${n} 个体型 · ${vs.length} 份`;
  $('#note').textContent = album ? '图片按原比例缩小并转为 PNG，保留完整构图。点击图片可查看大图。'
    : `网图 ${web} · 库内 ${vs.length-web}　左侧为体型，三张花色图均为参考。备题只生成执行包，不启动模型。`;
  const controls = `<button data-page="-1" ${page===1?'disabled':''}>上一页</button>${page} / ${total}<button data-page="1" ${page===total?'disabled':''}>下一页</button>`;
  $('#pages').innerHTML = $('footer').innerHTML = controls;
  $('#content').className = album?'album':'grid';
  $('#content').innerHTML = filtered.slice((page-1)*size,page*size).map(album?photo:row).join('') || '没有匹配的记录';
  $('#content').scrollLeft=0;

  const params = new URLSearchParams();
  for (const [k,v] of Object.entries({family,q,status:album?'':status,page:page>1?page:'',view:album?'photos':''})) if(v) params.set(k,v);
  history.replaceState(null,'','part1.html'+(params.size?'?'+params:''));
}
async function refresh(button,prepare) {
  const id = button.dataset.key;
  const msg = button.parentNode.nextElementSibling;
  const serial = button.dataset.request = String(1 + Number(button.dataset.request||0));
  if (prepare) button.disabled = true;
  try {
    const result = await api((prepare?'/prepare/':'/status/')+id,prepare?{method:'POST',headers:{'X-Recipe-Launch':'1'}}:undefined);
    if(serial!==button.dataset.request || !button.isConnected || result.state==='idle') return;
    const busy = ['staging','queued'].includes(result.state);
    button.disabled = busy;
    button.textContent = ({queued:'排队中',staging:'正在备题',prepared:'查看题包',failed:'重新备题'})[result.state];
    if(busy) setTimeout(()=>{if(button.isConnected)refresh(button,false)},2200);
    if(result.state==='prepared'){
      msg.textContent = result.task;
      button.dataset.receipt = JSON.stringify(result,null,2);
    }
    if(result.state==='failed') msg.textContent = result.error;
  } catch(error) {if(serial===button.dataset.request){button.disabled=false;msg.textContent=error.message}}
}
async function init() {
  catalog = await api('');
  const m=catalog.manifest;
  $('#stats').innerHTML=[[m.body_count,'个体型'],[m.task_count,'份配方'],[m.totals.ready,'份动作达标'],[m.hold.length,'份待补动作'],[m.photo_count,'张网图']].map(([number,label])=>`<div><strong>${number}</strong><small>${label}</small></div>`).join('');
  for(const group of m.groups) $('#family').add(new Option(group.label+' · '+group.bodies,group.family));
  const params=new URLSearchParams(location.search);
  album=params.get('view')==='photos';
  page=parseInt(params.get('page'),10)||1;
  for(const key of ['family','status','q']){
    const element=$('#'+key);
    element.value=params.get(key)||'';
    if(!element.value)element.value='';
    element.oninput=()=>{page=1;draw()};
  }
  $('#plans').onclick=()=>{album=false;page=1;draw()};
  $('#photos').onclick=()=>{album=true;page=1;draw()};
  $('#close').onclick=()=>$('dialog').close();
  $('#skill').onclick=async()=>{try{show('Harbor · 执行版 Skill',(await api('/skill')).execution)}catch(e){show('加载失败',e.message)}};
  document.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.dataset.page){page+=Number(button.dataset.page);draw();$('.bar').scrollIntoView()}
    if(button.dataset.proof)show('Harbor 导入回执',JSON.stringify(catalog.proof,null,2));
    if(button.dataset.receipt)show('执行题包 · 未提交模型',button.dataset.receipt);
    else if(button.dataset.key)refresh(button,true);
  });
  draw();
}
init().catch(e=>{$('#note').textContent='加载失败　'+e.message});
