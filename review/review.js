'use strict';

const gtByBatch = {
  'cotw-bear-v4': [
    {name: '大熊猫', file: 'giant-panda-de276f7a'},
    {name: '北极熊', file: 'polar-bear-67e8fa54'},
    {name: '棕熊', file: 'brown-bear-4001afa8'}
  ]
};

async function loadProducts({ batch, catalog }) {
  const catalogURL = new URL(catalog, location.href);
  const response = await fetch(catalogURL, { cache: 'no-store' });
  if (!response.ok) throw new Error('Catalog unavailable');
  const { items } = await response.json();

  // Each registered catalog identifies its synthetic products, regardless of species or task ID format.
  return items.filter(row =>
    typeof row.id === 'string' && row.id &&
    /^[0-9a-f]{64}$/.test(row.sha256) &&
    row.published_video === 'media/' + row.sha256 + '.mp4'
  ).sort((a, b) =>
    String(a.group || '').localeCompare(String(b.group || '')) || Number(a.number) - Number(b.number)
  ).map(row => ({ ...row, batch, videoURL: new URL(row.published_video, catalogURL).href }));
}

async function openReview() {
  const element = id => document.getElementById(id);
  const assignment = new URLSearchParams(location.hash.slice(1)).get('assignment');
  const prefix = 'ultra-animal-review:';
  let storageAvailable = true;
  function read(key) {
    try { return localStorage.getItem(prefix + key); }
    catch { storageAvailable = false; return null; }
  }
  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(prefix + key);
      else localStorage.setItem(prefix + key, value);
    } catch { storageAvailable = false; }
  }

  let token = assignment || read('solo-token');
  if (!token) {
    token = 'solo.' + Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2,'0')).join('');
    write('solo-token', token);
  }
  let session;
  let offline = false;
  try { session = await reviewAPI('open', token, {current_media: true}); }
  catch (error) {
    if (assignment) throw error;
    offline = true;
    session = {answers: {}};
  }
  let rows = session.rows;
  if (!assignment) {
    const response = await fetch('catalogs.json', {cache:'no-store'});
    if (!response.ok) throw new Error('暂时无法读取资产清单');
    const sources = await response.json();
    rows = (await Promise.all(sources.map(loadProducts))).flat();
    for (const row of rows) row.key = [row.batch, row.id, row.candidate_sha256 || row.sha256].join('/');
  }
  if (!rows.length) { element('loading').textContent = '暂无已发布的审核任务。'; return; }
  const answers = session.answers;
  const pendingRevisions = session.pending_revisions || {};
  const lastBatch = read('current-batch') || rows[0].batch;
  const saved = read(lastBatch + ':position');
  let index = assignment ? rows.findIndex(row => !answers[row.key]) : rows.findIndex(row => row.batch === lastBatch && row.id === saved);
  if (!assignment) {
    const withdrawn = rows.findIndex(row => pendingRevisions[row.key]);
    if (withdrawn >= 0) index = withdrawn;
  }
  if (index < 0) index = assignment ? rows.length - 1 : 0;
  let busy = false;
  const video = element('video');
  const note = element('note');
  const normal = element('normal');
  const status = element('save-status');
  let referenceBatch;
  function showReferences(batch) {
    if (referenceBatch === batch) return;
    referenceBatch = batch;
    const references = gtByBatch[batch] || [];
    const list = element('gt-list');
    list.replaceChildren(...references.map(({name, file}) => {
      const figure = document.createElement('figure');
      const clip = document.createElement('video');
      const caption = document.createElement('figcaption');
      clip.controls = true;
      clip.muted = clip.defaultMuted = true;
      clip.loop = clip.playsInline = true;
      clip.autoplay = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      clip.preload = 'metadata';
      clip.poster = 'gt/' + file + '.jpg';
      clip.src = 'gt/' + file + '.mp4';
      clip.setAttribute('aria-label', name + ' GT 参考渲染');
      caption.textContent = name;
      figure.append(clip, caption);
      return figure;
    }));
    element('gt-references').hidden = !references.length;
    element('review-layout').classList.toggle('with-gt', references.length > 0);
  }
  function noteKey(row) {
    const base = row.batch + ':note:' + row.id + ':' + (row.candidate_sha256 || row.sha256);
    return assignment ? 'assignment:' + token + ':' + base : base;
  }
  function controls() {
    const previous = element('previous'), send = element('submit-review');
    const last = index === rows.length - 1;
    const answer = answers[rows[index].key];
    const submitted = answer?.media_sha256 === rows[index].sha256 && answer;
    previous.disabled = busy || index === 0;
    note.disabled = busy;
    normal.disabled = busy || (last && submitted?.note === '' && !note.value);
    send.disabled = busy || (last && submitted && note.value === submitted.note);
  }
  function show() {
    const row = rows[index];
    showReferences(row.batch);
    if (!assignment) {
      write(row.batch + ':position', row.id);
      write('current-batch', row.batch);
    }
    element('pending').hidden = true;
    video.hidden = false;
    video.src = row.videoURL;
    video.play().catch(() => {});
    element('name').textContent = [[row.group, row.number].filter(Boolean).join(' · '), row.body || row.name].filter(Boolean).join('　') || row.id;
    element('variant').textContent = [row.coat, row.groom, row.action].filter(Boolean).join(' · ');
    const percent = (index + 1) / rows.length * 100;
    element('position').textContent = (index + 1) + ' / ' + rows.length;
    element('percent').textContent = Math.round(percent) + '%';
    element('progress').setAttribute('aria-valuemax', rows.length);
    element('progress').setAttribute('aria-valuenow', index + 1);
    element('progress-fill').style.width = percent + '%';
    const draft = read(noteKey(row));
    const submitted = answers[row.key];
    note.value = draft ?? submitted?.note ?? '';
    status.classList.toggle('error', offline);
    const hint = offline ? '后台暂未连接，请重新提交。' :
      submitted && submitted.media_sha256 !== row.sha256 ? '已有意见对应此前的预览，可核对当前画面后重新提交。' :
      submitted && submitted.note === note.value
        ? (submitted.note.trim() ? '已提交问题。' : '已提交：这条资产没问题。')
        : '填写问题后点“提交这条意见”，或点“这条资产没问题”。';
    const finished = index === rows.length - 1 && submitted && submitted.note === note.value && rows.every(item => answers[item.key]);
    status.textContent = (assignment ? session.name + ' · ' : '') + hint + (finished ? ' 本组审核已完成。' : '');
    controls();
  }

  video.addEventListener('error', () => {
    if (!video.error) return;
    video.hidden = true;
    element('pending').hidden = false;
  });
  note.addEventListener('input', () => {
    write(noteKey(rows[index]), note.value);
    status.classList.toggle('error', !storageAvailable);
    status.textContent = storageAvailable ? '草稿已保存在此设备，点“提交这条意见”保存。' : '草稿仅保留在此页，点“提交这条意见”保存。';
    controls();
  });
  element('previous').addEventListener('click', () => {
    if (!busy && index > 0) { index--; show(); }
  });
  async function submit(noteToSave) {
    if (busy) return;
    const row = rows[index];
    busy = true;
    status.classList.remove('error');
    status.textContent = '正在提交…';
    controls();
    try {
      const rev = answers[row.key]?.rev ?? pendingRevisions[row.key] ?? 0;
      const result = await reviewAPI('submit', token, {key: row.key, media_sha256: row.sha256, note: noteToSave, rev});
      answers[row.key] = result;
      delete pendingRevisions[row.key];
      offline = false;
      write(noteKey(row), null);
      if (index < rows.length - 1) index++;
      show();
    } catch (error) {
      status.classList.add('error');
      status.textContent = error.message;
    } finally { busy = false; controls(); }
  }
  element('submit-review').addEventListener('click', () => {
    if (note.value.trim()) return submit(note.value);
    status.textContent = '请填写问题，或点“这条资产没问题”。';
    note.focus();
  });
  normal.addEventListener('click', () => {
    if (busy) return;
    const previousNote = answers[rows[index].key]?.note;
    if ((note.value.trim() || previousNote?.trim()) &&
        !window.confirm('此条已有问题记录。确定清除问题并标记为“这条资产没问题”吗？')) return;
    submit('');
  });
  show();
  element('loading').hidden = true;
  element('review').hidden = false;
}

openReview().catch(error => {
  document.getElementById('loading').textContent = error.message + '。请稍后刷新。';
});
